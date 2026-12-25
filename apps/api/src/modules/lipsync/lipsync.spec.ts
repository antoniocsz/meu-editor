import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import {
  avatarBox,
  BLINK_SECONDS,
  blinkingAt,
  blinkTimeline,
  mouthAsset,
  mouthTimeline,
  shapeAt,
  withBlinks,
  type MouthCue
} from '@saas/contracts'
import { buildApp } from '../../server'
import { openDb, type Db } from '../../storage'
import { parseRhubarb } from './engine'
import { projectCredits } from '../render/renderer'
import type { VideoProject } from '@saas/contracts'
import { cuesFromVolume, VOLUME_FPS } from './volume'

const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'lipsync-'))
const previousDataDir = process.env.DATA_DIR
const FF = ffmpegPath as unknown as string

function make(args: string[], ext: string): Buffer {
  const out = path.join(tempData, `fixture-${Math.random().toString(36).slice(2)}.${ext}`)
  execFileSync(FF, ['-y', '-hide_banner', '-loglevel', 'error', ...args, out])
  return fs.readFileSync(out)
}

const BOUNDARY = '----lipsync-test'
const multipart = (filename: string, mime: string, body: Buffer) =>
  Buffer.concat([
    Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`),
    body,
    Buffer.from(`\r\n--${BOUNDARY}--\r\n`)
  ])

describe('bocas (funções puras)', () => {
  it('pelo volume: silêncio fica em repouso e a fala abre a boca', () => {
    const rate = 1200
    const samples = new Float32Array(rate * 2)
    // 0–0,5 s silêncio; 0,5–1,5 s tom forte; 1,5–2 s silêncio.
    for (let i = rate * 0.5; i < rate * 1.5; i++) samples[i] = 0.5 * Math.sin((2 * Math.PI * 200 * i) / rate)
    const cues = cuesFromVolume(samples, rate)
    expect(shapeAt(cues, 0.2)).toBe('X')
    expect(['C', 'D']).toContain(shapeAt(cues, 1))
    expect(shapeAt(cues, 1.8)).toBe('X')
    // Trechos iguais unidos: poucas marcas, sempre em sequência.
    expect(cues.length).toBeLessThan(2 * VOLUME_FPS)
    cues.slice(1).forEach((cue, i) => expect(cue.start).toBeCloseTo(cues[i]!.end, 3))
  })

  it('lê a saída do Rhubarb e trata formato desconhecido como repouso', () => {
    const cues = parseRhubarb(
      JSON.stringify({ mouthCues: [{ start: 0, end: 0.1, value: 'X' }, { start: 0.1, end: 0.3, value: 'D' }, { start: 0.3, end: 0.4, value: 'Z' }] })
    )
    expect(cues).toEqual([
      { start: 0, end: 0.1, shape: 'X' },
      { start: 0.1, end: 0.3, shape: 'D' },
      { start: 0.3, end: 0.4, shape: 'X' }
    ])
  })

  it('monta a boca do vídeo inteiro: repouso fora das falas, marcas no tempo de cada fala', () => {
    const cues: MouthCue[] = [
      { start: 0, end: 0.2, shape: 'B' },
      { start: 0.2, end: 0.5, shape: 'D' },
      { start: 0.5, end: 2, shape: 'C' }
    ]
    const timeline = mouthTimeline([{ start: 1, duration: 1, cues }], 3)
    expect(timeline).toEqual([
      { start: 0, end: 1, shape: 'X' },
      { start: 1, end: 1.2, shape: 'B' },
      { start: 1.2, end: 1.5, shape: 'D' },
      { start: 1.5, end: 2, shape: 'C' },
      { start: 2, end: 3, shape: 'X' }
    ])
    // Nunca passa do fim do vídeo.
    expect(mouthTimeline([{ start: 2.5, duration: 1, cues }], 3).at(-1)!.end).toBe(3)
  })

  it('usa a boca parecida quando falta a imagem do formato', () => {
    const mouths = { A: 'img-a', C: 'img-c' }
    expect(mouthAsset(mouths, 'X')).toBe('img-a')
    expect(mouthAsset(mouths, 'H')).toBe('img-c')
    expect(mouthAsset(mouths, 'D')).toBe('img-c')
    expect(mouthAsset(mouths, 'F')).toBe('img-a')
    expect(mouthAsset({}, 'A')).toBeNull()
  })

  it('posiciona o avatar com tamanho par, margem nas laterais e colado embaixo', () => {
    const box = avatarBox({ show: true, position: 'bottom-right', size: 0.4 }, { width: 1080, height: 1920 }, { width: 512, height: 640 })
    expect(box).toEqual({ x: 1080 - 432 - 43, y: 1920 - 540, width: 432, height: 540 })
    const odd = avatarBox({ show: true, position: 'bottom-left', size: 0.35 }, { width: 1080, height: 1920 }, { width: 100, height: 101 })
    expect(odd.y + odd.height).toBe(1920)
    expect(odd.x).toBe(43)
    const center = avatarBox({ show: true, position: 'center', size: 0.31 }, { width: 1080, height: 1080 }, { width: 100, height: 100 })
    expect(center.width % 2).toBe(0)
    expect(center.height % 2).toBe(0)
  })
})

describe('piscar', () => {
  it('pisca a cada 3 a 5 s, nos mesmos instantes, e prefere a pausa da fala', () => {
    const silent: MouthCue[] = [{ start: 0, end: 20, shape: 'X' }]
    const blinks = blinkTimeline(silent, 20)
    expect(blinks.map((blink) => Number(blink.start.toFixed(2)))).toEqual([1.6, 5, 9.6, 12.4, 17.6])
    for (const blink of blinks) expect(blink.end - blink.start).toBeCloseTo(BLINK_SECONDS)
    // O fim do vídeo não muda as piscadas de antes dele.
    expect(blinkTimeline([{ start: 0, end: 10, shape: 'X' }], 10)).toEqual(blinks.filter((blink) => blink.end <= 10))

    // Falando de 1 s a 2,5 s: a piscada das 1,6 s vai para a pausa mais perto (antes da fala).
    const talking: MouthCue[] = [
      { start: 0, end: 1, shape: 'X' },
      { start: 1, end: 2.5, shape: 'D' },
      { start: 2.5, end: 3, shape: 'X' }
    ]
    expect(blinkTimeline(talking, 3)).toEqual([{ start: 1 - BLINK_SECONDS, end: 1 }])
    // Fala longa, sem pausa perto: pisca falando mesmo.
    const long: MouthCue[] = [{ start: 0, end: 10, shape: 'C' }]
    expect(blinkTimeline(long, 10)[0]).toEqual({ start: 1.6, end: 1.6 + BLINK_SECONDS })
    expect(blinkingAt(blinks, 1.65)).toBe(true)
    expect(blinkingAt(blinks, 1.8)).toBe(false)
  })

  it('põe os olhos fechados no lugar da boca durante a piscada', () => {
    const mouths: MouthCue[] = [
      { start: 0, end: 1, shape: 'X' },
      { start: 1, end: 2, shape: 'D' }
    ]
    expect(withBlinks(mouths, [{ start: 0.9, end: 1.1 }])).toEqual([
      { start: 0, end: 0.9, shape: 'X' },
      { start: 0.9, end: 1.1, shape: 'blink' },
      { start: 1.1, end: 2, shape: 'D' }
    ])
    expect(withBlinks(mouths, [])).toEqual(mouths)
  })
})

describe('bocas na API', () => {
  let app: FastifyInstance
  let db: Db
  let rhubarbCalls = 0
  let rhubarbFails = false
  let useRhubarb = false

  beforeAll(async () => {
    process.env.DATA_DIR = tempData
    db = openDb(':memory:')
    app = buildApp({
      db,
      lipsync: {
        hasRhubarb: () => useRhubarb,
        rhubarb: async () => {
          rhubarbCalls += 1
          if (rhubarbFails) throw new Error('quebrou')
          return [{ start: 0, end: 0.5, shape: 'D' }]
        }
      }
    })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    process.env.DATA_DIR = previousDataDir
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

  it('calcula pelo volume sem Rhubarb e pelo Rhubarb quando há (com cache e reserva)', async () => {
    const wav = await upload('fala.wav', 'audio/wav', make(['-f', 'lavfi', '-i', 'sine=frequency=300:duration=1.5', '-c:a', 'pcm_s16le'], 'wav'))

    const byVolume = (await app.inject({ method: 'GET', url: `/api/assets/${wav.id}/mouth-cues` })).json()
    expect(byVolume.source).toBe('volume')
    expect(byVolume.cues.length).toBeGreaterThan(0)

    useRhubarb = true
    const first = (await app.inject({ method: 'GET', url: `/api/assets/${wav.id}/mouth-cues` })).json()
    const second = (await app.inject({ method: 'GET', url: `/api/assets/${wav.id}/mouth-cues` })).json()
    expect(first).toEqual({ assetId: wav.id, source: 'rhubarb', cues: [{ start: 0, end: 0.5, shape: 'D' }] })
    expect(second.source).toBe('rhubarb')
    expect(rhubarbCalls).toBe(1)

    const other = await upload('outra.wav', 'audio/wav', make(['-f', 'lavfi', '-i', 'sine=frequency=200:duration=1', '-c:a', 'pcm_s16le'], 'wav'))
    rhubarbFails = true
    const fallback = (await app.inject({ method: 'GET', url: `/api/assets/${other.id}/mouth-cues` })).json()
    expect(fallback.source).toBe('volume')
    useRhubarb = false
    rhubarbFails = false
  })

  it('recusa bocas para o que não é áudio', async () => {
    const png = await upload('boca.png', 'image/png', make(['-f', 'lavfi', '-i', 'color=c=red:s=8x8', '-frames:v', '1'], 'png'))
    const res = await app.inject({ method: 'GET', url: `/api/assets/${png.id}/mouth-cues` })
    expect(res.statusCode).toBe(422)
  })

  it('guarda as bocas do avatar, aceita só imagens e solta a boca apagada da Biblioteca', async () => {
    const avatar = (await app.inject({ method: 'POST', url: '/api/avatars', payload: { name: 'Boneco' } })).json()
    const red = await upload('a.png', 'image/png', make(['-f', 'lavfi', '-i', 'color=c=red:s=8x8', '-frames:v', '1'], 'png'))
    const blue = await upload('d.png', 'image/png', make(['-f', 'lavfi', '-i', 'color=c=blue:s=8x8', '-frames:v', '1'], 'png'))
    const wav = await upload('x.wav', 'audio/wav', make(['-f', 'lavfi', '-i', 'sine=duration=1', '-c:a', 'pcm_s16le'], 'wav'))

    const set = await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { mouths: { A: red.id, D: blue.id } } })
    expect(set.json().mouths).toEqual({ A: red.id, D: blue.id })
    const wrong = await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { mouths: { B: wav.id } } })
    expect(wrong.statusCode).toBe(400)
    const cleared = await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { mouths: { D: null } } })
    expect(cleared.json().mouths).toEqual({ A: red.id })

    const blink = await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { blinkAssetId: blue.id } })
    expect(blink.json().blinkAssetId).toBe(blue.id)
    const blinkWrong = await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { blinkAssetId: wav.id } })
    expect(blinkWrong.statusCode).toBe(400)

    await app.inject({ method: 'DELETE', url: `/api/assets/${red.id}` })
    expect((await app.inject({ method: 'GET', url: `/api/avatars/${avatar.id}` })).json().mouths).toEqual({})
    await app.inject({ method: 'DELETE', url: `/api/assets/${blue.id}` })
    expect((await app.inject({ method: 'GET', url: `/api/avatars/${avatar.id}` })).json().blinkAssetId).toBeNull()
  })

  it('guarda o crédito do estilo DiceBear nas bocas e põe uma vez nos créditos do vídeo', async () => {
    const png = make(['-f', 'lavfi', '-i', 'color=c=green:s=8x8', '-frames:v', '1'], 'png')
    const withCredit = async (credit: string) =>
      app.inject({
        method: 'POST',
        url: '/api/assets',
        headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
        payload: Buffer.concat([
          Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="credit"\r\n\r\n${credit}\r\n`),
          multipart('boca.png', 'image/png', png)
        ])
      })
    const unknown = await withCredit('dicebear:nao-existe')
    expect(unknown.statusCode).toBe(400)
    const free = await withCredit('qualquer coisa')
    expect(free.statusCode).toBe(400)

    const a = (await withCredit('dicebear:adventurer')).json()
    const b = (await withCredit('dicebear:adventurer')).json()
    expect(a.credit).toMatchObject({ source: 'dicebear', creator: 'Lisa Wischofsky', license: 'by', licenseVersion: '4.0' })
    expect(a.credit.attribution).toContain('CC BY 4.0')

    const avatar = (await app.inject({ method: 'POST', url: '/api/avatars', payload: { name: 'Estilo' } })).json()
    await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { mouths: { X: a.id, A: b.id } } })
    const project = (show: boolean) =>
      ({
        clips: [],
        captions: [],
        overlays: [],
        narration: { avatarId: avatar.id, volume: 1, lines: [], display: { show, position: 'bottom-right', size: 0.4 } }
      }) as unknown as VideoProject
    expect(projectCredits(db, project(true))).toHaveLength(1)
    expect(projectCredits(db, project(false))).toHaveLength(0)
  })

  it('o status do Rhubarb diz o que falta', async () => {
    const status = (await app.inject({ method: 'GET', url: '/api/lipsync/engine' })).json()
    expect(['missing', 'unsupported', 'ready']).toContain(status.state)
  })
})
