import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import type { FastifyInstance } from 'fastify'
import type { BeatAnalysis } from '@saas/contracts'
import { assetFilePath, dataRoot, type Db } from '../../storage'
import { getAsset, getAssetFile } from '../assets/repository'
import { detectBeats, SAMPLE_RATE } from './detect'

/** Teto de áudio analisado: trilhas maiores são cortadas (não há vídeo curto tão longo). */
const MAX_SECONDS = 15 * 60
/** Sobe quando o algoritmo mudar: invalida o cache antigo. */
const CACHE_VERSION = 1

/** Decodifica para PCM float mono a 22 050 Hz pela saída padrão do FFmpeg. */
export function decodeMono(file: string, timeoutMs = 120_000): Promise<Float32Array> {
  const bin = process.env.FFMPEG_PATH || ffmpegPath
  if (!bin) return Promise.reject(new Error('FFmpeg não encontrado'))
  return new Promise((resolve, reject) => {
    const args = ['-hide_banner', '-loglevel', 'error', '-t', String(MAX_SECONDS), '-i', file, '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 'f32le', '-']
    const child = spawn(bin, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks: Buffer[] = []
    let stderr = ''
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.stderr.on('data', (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-1000)
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0) {
        reject(new Error(`FFmpeg não conseguiu ler o áudio (${code}): ${stderr.trim().slice(-200)}`))
        return
      }
      const buffer = Buffer.concat(chunks)
      const usable = buffer.byteLength - (buffer.byteLength % 4)
      resolve(new Float32Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + usable)))
    })
  })
}

const cacheFile = (assetId: string) => path.join(dataRoot(), 'cache', 'beats', `${assetId}.json`)

function readCache(assetId: string): BeatAnalysis | null {
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile(assetId), 'utf8')) as BeatAnalysis & { version?: number }
    if (cached.version !== CACHE_VERSION) return null
    return { assetId: cached.assetId, bpm: cached.bpm, beats: cached.beats, durationSeconds: cached.durationSeconds }
  } catch {
    return null
  }
}

export interface BeatDeps {
  decode: (file: string) => Promise<Float32Array>
}

export function registerBeatRoutes(app: FastifyInstance, db: Db, deps: BeatDeps = { decode: decodeMono }) {
  /** Em andamento por asset: dois pedidos seguidos não analisam a mesma música duas vezes. */
  const running = new Map<string, Promise<BeatAnalysis>>()

  app.get<{ Params: { id: string } }>('/api/assets/:id/beats', async (req, reply) => {
    const asset = getAsset(db, req.params.id)
    if (asset.kind !== 'audio' && asset.kind !== 'video') {
      reply.code(400)
      return { error: `"${asset.name}" não é áudio nem vídeo` }
    }
    const cached = readCache(asset.id)
    if (cached) return cached

    let job = running.get(asset.id)
    if (!job) {
      job = (async () => {
        const samples = await deps.decode(assetFilePath(getAssetFile(db, asset.id)))
        const { bpm, beats } = detectBeats(samples)
        const analysis: BeatAnalysis = {
          assetId: asset.id,
          bpm,
          beats,
          durationSeconds: Math.round((samples.length / SAMPLE_RATE) * 1000) / 1000
        }
        fs.mkdirSync(path.dirname(cacheFile(asset.id)), { recursive: true })
        fs.writeFileSync(cacheFile(asset.id), JSON.stringify({ version: CACHE_VERSION, ...analysis }))
        return analysis
      })().finally(() => running.delete(asset.id))
      running.set(asset.id, job)
    }
    try {
      return await job
    } catch (error) {
      req.log.warn({ err: error }, 'análise de batidas falhou')
      reply.code(422)
      return { error: error instanceof Error ? error.message : String(error) }
    }
  })
}
