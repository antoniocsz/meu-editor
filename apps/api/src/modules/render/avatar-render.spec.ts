import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb, type Db } from '../../storage'
import { createRenderJob, getRenderJob } from './repository'
import { executeRender } from './renderer'

const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-render-'))
const previousDataDir = process.env.DATA_DIR
const previousMode = process.env.RENDER_MODE
const FF = ffmpegPath as unknown as string

function make(args: string[], ext: string): Buffer {
  const out = path.join(tempData, `fixture-${Math.random().toString(36).slice(2)}.${ext}`)
  execFileSync(FF, ['-y', '-hide_banner', '-loglevel', 'error', ...args, out])
  return fs.readFileSync(out)
}

/** Cor (RGB) do pixel no ponto, no quadro do tempo `time`. */
function pixel(file: string, time: number, x: number, y: number): number[] {
  const raw = execFileSync(FF, [
    '-hide_banner', '-loglevel', 'error', '-ss', String(time), '-i', file, '-frames:v', '1',
    '-vf', `crop=2:2:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'
  ])
  return [...raw.subarray(0, 3)]
}

const BOUNDARY = '----avatar-render'
const multipart = (filename: string, mime: string, body: Buffer) =>
  Buffer.concat([
    Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`),
    body,
    Buffer.from(`\r\n--${BOUNDARY}--\r\n`)
  ])

describe('render com o avatar falando', () => {
  let app: FastifyInstance
  let db: Db

  beforeAll(async () => {
    process.env.DATA_DIR = tempData
    delete process.env.RENDER_MODE
    db = openDb(':memory:')
    app = buildApp({ db, lipsync: { hasRhubarb: () => false } })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    process.env.DATA_DIR = previousDataDir
    if (previousMode !== undefined) process.env.RENDER_MODE = previousMode
    fs.rmSync(tempData, { recursive: true, force: true })
  })

  const upload = async (name: string, mime: string, body: Buffer) =>
    (
      await app.inject({
        method: 'POST',
        url: '/api/assets',
        headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
        payload: multipart(name, mime, body)
      })
    ).json()

  it('troca a boca no tempo da fala, por cima do vídeo e com o som da fala', async () => {
    const clip = await upload(
      'fundo.mp4',
      'video/mp4',
      make(['-f', 'lavfi', '-i', 'color=c=gray:s=360x640:d=3:r=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p'], 'mp4')
    )
    const speech = await upload('fala.wav', 'audio/wav', make(['-f', 'lavfi', '-i', 'sine=frequency=300:duration=1.5', '-c:a', 'pcm_s16le'], 'wav'))
    const red = await upload('repouso.png', 'image/png', make(['-f', 'lavfi', '-i', 'color=c=red:s=64x64', '-frames:v', '1'], 'png'))
    const blue = await upload('aberta.png', 'image/png', make(['-f', 'lavfi', '-i', 'color=c=blue:s=64x64', '-frames:v', '1'], 'png'))
    const green = await upload('olhos.png', 'image/png', make(['-f', 'lavfi', '-i', 'color=c=lime:s=64x64', '-frames:v', '1'], 'png'))

    const avatar = (await app.inject({ method: 'POST', url: '/api/avatars', payload: { name: 'Boneco' } })).json()
    await app.inject({
      method: 'PATCH',
      url: `/api/avatars/${avatar.id}`,
      payload: { mouths: { X: red.id, A: red.id, B: blue.id, C: blue.id, D: blue.id }, blinkAssetId: green.id }
    })
    const content = (await app.inject({ method: 'POST', url: '/api/contents', payload: { title: 'Boneco falando', format: 'video' } })).json()
    const saved = await app.inject({
      method: 'PUT',
      url: `/api/contents/${content.id}/video`,
      payload: {
        clips: [{ id: 'c1', assetId: clip.id, name: 'Fundo', trimStart: 0, trimEnd: 3 }],
        captions: [],
        overlays: [],
        narration: {
          avatarId: avatar.id,
          volume: 1,
          lines: [{ id: 'l1', text: 'Oi', assetId: speech.id, start: 1, duration: 1.5 }],
          display: { show: true, position: 'center', size: 0.5 }
        }
      }
    })
    expect(saved.statusCode).toBe(200)

    const job = createRenderJob(db, content.id, '9:16')
    await executeRender(db, job)
    const done = getRenderJob(db, job.id)
    expect(done.error).toBeNull()
    expect(done.status).toBe('done')
    const file = done.outputPath as string

    // Centro do quadro 1080×1920: repouso (vermelho) antes da fala, boca aberta (azul) durante.
    const before = pixel(file, 0.5, 540, 960)
    const during = pixel(file, 1.8, 540, 960)
    const after = pixel(file, 2.8, 540, 960)
    expect(before[0]).toBeGreaterThan(180)
    expect(before[2]).toBeLessThan(80)
    expect(during[2]).toBeGreaterThan(180)
    expect(during[0]).toBeLessThan(80)
    expect(after[0]).toBeGreaterThan(180)
    // Piscada: a das 1,6 s cai na pausa antes da fala (0,85 s a 1 s), com os olhos fechados (verde).
    const blinking = pixel(file, 0.92, 540, 960)
    expect(blinking[1]).toBeGreaterThan(180)
    expect(blinking[0]).toBeLessThan(80)
    // Fora do avatar continua o fundo cinza.
    const outside = pixel(file, 1.8, 40, 40)
    expect(Math.abs(outside[0]! - outside[2]!)).toBeLessThan(20)

    // A fala (1 s a 2,5 s) está no áudio; antes dela, silêncio.
    const meanDb = (from: number, to: number) => {
      const log = spawnSync(FF, ['-hide_banner', '-ss', String(from), '-to', String(to), '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], {
        encoding: 'utf8'
      }).stderr
      return Number(/mean_volume:\s*(-?[\d.]+|-inf)/.exec(log)?.[1]?.replace('-inf', '-100') ?? -100)
    }
    expect(meanDb(1.2, 2.3)).toBeGreaterThan(-30)
    expect(meanDb(0, 0.8)).toBeLessThan(-60)
  }, 120_000)

  it('dois avatares conversando: cada um no seu canto, só mexe a boca de quem fala', async () => {
    const png = (color: string) =>
      make(['-f', 'lavfi', '-i', `color=c=${color}:s=64x64`, '-frames:v', '1'], 'png')
    const clip = await upload(
      'fundo.mp4',
      'video/mp4',
      make(['-f', 'lavfi', '-i', 'color=c=gray:s=360x640:d=3.5:r=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p'], 'mp4')
    )
    const tone = () => make(['-f', 'lavfi', '-i', 'sine=frequency=300:duration=1', '-c:a', 'pcm_s16le'], 'wav')
    const first = await upload('fala-1.wav', 'audio/wav', tone())
    const second = await upload('fala-2.wav', 'audio/wav', tone())
    const [red, blue, yellow, cyan] = await Promise.all(
      ['red', 'blue', 'yellow', 'cyan'].map((color) => upload(`${color}.png`, 'image/png', png(color)))
    )
    const createWith = async (name: string, rest: { id: string }, open: { id: string }) => {
      const created = (await app.inject({ method: 'POST', url: '/api/avatars', payload: { name } })).json()
      await app.inject({
        method: 'PATCH',
        url: `/api/avatars/${created.id}`,
        payload: { mouths: { X: rest.id, A: rest.id, B: open.id, C: open.id, D: open.id } }
      })
      return created as { id: string }
    }
    const tonho = await createWith('Tonho', red!, blue!)
    const miih = await createWith('Miih', yellow!, cyan!)
    const content = (await app.inject({ method: 'POST', url: '/api/contents', payload: { title: 'Conversa', format: 'video' } })).json()
    const saved = await app.inject({
      method: 'PUT',
      url: `/api/contents/${content.id}/video`,
      payload: {
        clips: [{ id: 'c1', assetId: clip.id, name: 'Fundo', trimStart: 0, trimEnd: 3.5 }],
        captions: [],
        overlays: [],
        narration: {
          avatarId: tonho.id,
          volume: 1,
          lines: [
            { id: 'l1', text: 'Oi, Miih!', assetId: first.id, start: 0.5, duration: 1 },
            { id: 'l2', text: 'Oi, Tonho!', assetId: second.id, start: 2, duration: 1, avatarId: miih.id }
          ],
          // A Miih não tem ajuste: vai para o canto livre (embaixo à direita), do tamanho do Tonho.
          display: { show: true, position: 'bottom-left', size: 0.3 }
        }
      }
    })
    expect(saved.statusCode).toBe(200)

    const job = createRenderJob(db, content.id, '9:16')
    await executeRender(db, job)
    const done = getRenderJob(db, job.id)
    expect(done.error).toBeNull()
    const file = done.outputPath as string

    // Caixas de 324 px que encostam embaixo: Tonho em x 43, Miih em x 713 (quadro 1080×1920).
    const tonhoAt = (time: number) => pixel(file, time, 205, 1758)
    const miihAt = (time: number) => pixel(file, time, 875, 1758)
    // Tonho fala (0,5 a 1,5 s): boca aberta (azul); Miih em repouso (amarelo).
    expect(tonhoAt(1)[2]).toBeGreaterThan(180)
    expect(tonhoAt(1)[0]).toBeLessThan(80)
    expect(miihAt(1)[0]).toBeGreaterThan(180)
    expect(miihAt(1)[2]).toBeLessThan(80)
    // Miih fala (2 a 3 s): boca aberta (ciano); Tonho em repouso (vermelho).
    expect(miihAt(2.5)[0]).toBeLessThan(80)
    expect(miihAt(2.5)[2]).toBeGreaterThan(180)
    expect(tonhoAt(2.5)[0]).toBeGreaterThan(180)
    expect(tonhoAt(2.5)[2]).toBeLessThan(80)
    // Dinâmica (ligada com dois na tela): quem ouve recua para 90%, então o canto da caixa cheia
    // (x 48, y 1610) é avatar enquanto o Tonho fala e vira fundo cinza enquanto ele ouve.
    const corner = (time: number) => pixel(file, time, 48, 1610)
    const speaking = corner(1) // boca aberta: azul
    expect(Math.abs(speaking[0]! - speaking[2]!)).toBeGreaterThan(100)
    const listening = corner(2.5)
    expect(Math.abs(listening[0]! - listening[2]!)).toBeLessThan(20)
  }, 120_000)
})
