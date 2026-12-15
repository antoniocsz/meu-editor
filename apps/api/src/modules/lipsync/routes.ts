import fs from 'node:fs'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import type { LipSyncResult, MouthCue } from '@saas/contracts'
import { assetFilePath, dataRoot, type Db } from '../../storage'
import { getAsset, getAssetFile } from '../assets/repository'
import { decodeMono } from '../beats/routes'
import { SAMPLE_RATE } from '../beats/detect'
import { rhubarbPath, rhubarbStatus, runRhubarb, startRhubarbInstall } from './engine'
import { cuesFromVolume } from './volume'
import type { Fetcher } from '../transcription/local-engine'

/** Sobe quando o cálculo das bocas mudar: invalida o cache antigo. */
const CACHE_VERSION = 1

export interface LipSyncDeps {
  /** Rhubarb disponível? (teste injeta) */
  hasRhubarb?: () => boolean
  rhubarb?: (wav: string) => Promise<MouthCue[]>
  decode?: (file: string) => Promise<Float32Array>
  fetch?: Fetcher
}

const cacheFile = (assetId: string, source: LipSyncResult['source']) =>
  path.join(dataRoot(), 'cache', 'lipsync', `${assetId}-${source}.json`)

function readCache(assetId: string, source: LipSyncResult['source']): LipSyncResult | null {
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile(assetId, source), 'utf8')) as LipSyncResult & { version?: number }
    if (cached.version !== CACHE_VERSION) return null
    return { assetId, source, cues: cached.cues }
  } catch {
    return null
  }
}

function writeCache(result: LipSyncResult) {
  const file = cacheFile(result.assetId, result.source)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ version: CACHE_VERSION, ...result }))
}

/**
 * Bocas de um áudio da Biblioteca: pelo Rhubarb quando instalado (se ele falhar, pelo volume) e,
 * sem ele, pelo volume. Cada resultado fica em cache por arquivo e origem.
 */
export function createLipSync(db: Db, deps: LipSyncDeps = {}) {
  const hasRhubarb = deps.hasRhubarb ?? (() => Boolean(rhubarbPath()))
  const rhubarb = deps.rhubarb ?? ((wav: string) => runRhubarb(wav))
  const decode = deps.decode ?? decodeMono
  const running = new Map<string, Promise<LipSyncResult>>()

  async function compute(assetId: string): Promise<LipSyncResult> {
    const asset = getAsset(db, assetId)
    if (asset.kind !== 'audio') throw new Error('as bocas são calculadas só para áudios')
    const file = assetFilePath(getAssetFile(db, assetId))
    if (hasRhubarb()) {
      const cached = readCache(assetId, 'rhubarb')
      if (cached) return cached
      try {
        const result: LipSyncResult = { assetId, source: 'rhubarb', cues: await rhubarb(file) }
        writeCache(result)
        return result
      } catch {
        // cai para o volume: melhor uma boca simples que nenhuma
      }
    }
    const cached = readCache(assetId, 'volume')
    if (cached) return cached
    const result: LipSyncResult = { assetId, source: 'volume', cues: cuesFromVolume(await decode(file), SAMPLE_RATE) }
    writeCache(result)
    return result
  }

  return function mouthCues(assetId: string): Promise<LipSyncResult> {
    const key = `${assetId}:${hasRhubarb() ? 'r' : 'v'}`
    const current = running.get(key)
    if (current) return current
    const job = compute(assetId).finally(() => running.delete(key))
    running.set(key, job)
    return job
  }
}

export function registerLipSyncRoutes(app: FastifyInstance, db: Db, deps: LipSyncDeps = {}) {
  const mouthCues = createLipSync(db, deps)

  app.get('/api/lipsync/engine', async () => rhubarbStatus())

  app.post('/api/lipsync/engine', async (_req, reply) => {
    void startRhubarbInstall(deps.fetch)
    reply.code(202)
    return rhubarbStatus()
  })

  app.get<{ Params: { id: string } }>('/api/assets/:id/mouth-cues', async (req, reply) => {
    getAsset(db, req.params.id)
    try {
      return await mouthCues(req.params.id)
    } catch (err) {
      reply.code(422)
      return { error: err instanceof Error ? err.message : String(err) }
    }
  })

  return mouthCues
}
