import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb, type Db } from '../../storage'

const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'speech-'))
const previousDataDir = process.env.DATA_DIR
const previousKey = process.env.ELEVENLABS_API_KEY

function audio(source: string, seconds: number, ext: string, codec: string): Buffer {
  const out = path.join(tempData, `fixture-${Math.random().toString(36).slice(2)}.${ext}`)
  execFileSync(ffmpegPath as unknown as string, [
    '-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `${source}:duration=${seconds}`, '-c:a', codec, out
  ])
  return fs.readFileSync(out)
}

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)
const BOUNDARY = '----speech-test'
function multipart(filename: string, mime: string, body: Buffer, fields: Record<string, string> = {}) {
  const parts = Object.entries(fields).map(([name, value]) =>
    Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`)
  )
  return Buffer.concat([
    ...parts,
    Buffer.from(
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`
    ),
    body,
    Buffer.from(`\r\n--${BOUNDARY}--\r\n`)
  ])
}

type Call = { url: string; method: string; files: number; body?: unknown }
const calls: Call[] = []
let ttsStatus = 200
let voiceCounter = 0
let speech: Buffer

async function fakeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? 'GET'
  const files = init.body instanceof FormData ? init.body.getAll('files').length : 0
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
  calls.push({ url, method, files, body })
  if (url === 'https://api.elevenlabs.io/v1/voices/add') {
    voiceCounter += 1
    return Response.json({ voice_id: `voz-${voiceCounter}` })
  }
  if (url.startsWith('https://api.elevenlabs.io/v1/text-to-speech/')) {
    if (ttsStatus !== 200) return Response.json({ detail: { status: 'invalid_api_key', message: 'bad key' } }, { status: ttsStatus })
    return new Response(new Uint8Array(speech), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
  }
  if (url.startsWith('https://api.elevenlabs.io/v1/voices/') && method === 'DELETE') return new Response(null, { status: 200 })
  throw new Error(`requisição inesperada: ${method} ${url}`)
}

describe('falas com a voz do avatar', () => {
  let app: FastifyInstance
  let db: Db
  let tone: Buffer

  beforeAll(async () => {
    process.env.DATA_DIR = tempData
    db = openDb(':memory:')
    app = buildApp({ db, speech: { fetch: fakeFetch } })
    await app.ready()
    tone = audio('sine=frequency=220', 4, 'webm', 'libopus')
    speech = audio('sine=frequency=330', 1.5, 'mp3', 'libmp3lame')
  })

  beforeEach(() => {
    process.env.ELEVENLABS_API_KEY = 'xi-teste'
    ttsStatus = 200
    calls.length = 0
  })

  afterAll(async () => {
    await app.close()
    process.env.DATA_DIR = previousDataDir
    if (previousKey === undefined) delete process.env.ELEVENLABS_API_KEY
    else process.env.ELEVENLABS_API_KEY = previousKey
    fs.rmSync(tempData, { recursive: true, force: true })
  })

  const createAvatar = async (name = 'Tonho') =>
    (await app.inject({ method: 'POST', url: '/api/avatars', payload: { name } })).json()
  const addSample = (id: string) =>
    app.inject({
      method: 'POST',
      url: `/api/avatars/${id}/voice-samples`,
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
      payload: multipart('voz.webm', 'audio/webm', tone)
    })
  const speak = (id: string, text: string) =>
    app.inject({ method: 'POST', url: `/api/avatars/${id}/speak`, payload: { text } })

  it('diz se a ElevenLabs está disponível pela chave', async () => {
    delete process.env.ELEVENLABS_API_KEY
    const off = (await app.inject({ method: 'GET', url: '/api/speech/providers' })).json()
    expect(off[0]).toMatchObject({ id: 'elevenlabs', available: false })
    process.env.ELEVENLABS_API_KEY = 'xi-teste'
    const on = (await app.inject({ method: 'GET', url: '/api/speech/providers' })).json()
    expect(on[0]).toMatchObject({ id: 'elevenlabs', available: true })
  })

  it('pede a voz gravada antes de gerar falas', async () => {
    const avatar = await createAvatar()
    const res = await speak(avatar.id, 'Oi, gente!')
    expect(res.statusCode).toBe(400)
    expect(res.json().error).toContain('grave a voz')
    expect(calls).toHaveLength(0)
  })

  it('clona uma vez, reaproveita a voz e clona de novo quando as amostras mudam', async () => {
    const avatar = await createAvatar('Narrador')
    await addSample(avatar.id)

    const first = await speak(avatar.id, 'Oi, gente! Hoje tem dica nova.')
    expect(first.statusCode).toBe(201)
    expect(first.json().durationSeconds).toBeGreaterThan(1.3)
    const second = await speak(avatar.id, 'Bora lá.')
    expect(second.statusCode).toBe(201)

    const clones = calls.filter((call) => call.url.endsWith('/voices/add'))
    expect(clones).toHaveLength(1)
    expect(clones[0]!.files).toBe(1)
    const tts = calls.filter((call) => call.url.includes('/text-to-speech/'))
    expect(tts.map((call) => call.url)).toEqual([
      expect.stringContaining(`/text-to-speech/voz-${voiceCounter}?output_format=mp3_44100_128`),
      expect.stringContaining(`/text-to-speech/voz-${voiceCounter}?`)
    ])
    expect(tts[0]!.body).toMatchObject({ text: 'Oi, gente! Hoje tem dica nova.', model_id: 'eleven_multilingual_v2' })

    const asset = (await app.inject({ method: 'GET', url: `/api/assets/${first.json().assetId}` })).json()
    expect(asset).toMatchObject({ kind: 'audio', mime: 'audio/wav', tags: ['fala', 'avatar'] })
    expect(asset.name).toBe('Fala de Narrador: Oi, gente! Hoje tem dica nova..wav')

    let current = (await app.inject({ method: 'GET', url: `/api/avatars/${avatar.id}` })).json()
    expect(current.voiceClone).toMatchObject({ provider: 'elevenlabs', upToDate: true })

    await addSample(avatar.id)
    current = (await app.inject({ method: 'GET', url: `/api/avatars/${avatar.id}` })).json()
    expect(current.voiceClone.upToDate).toBe(false)

    const oldVoice = `voz-${voiceCounter}`
    calls.length = 0
    expect((await speak(avatar.id, 'Com a voz nova.')).statusCode).toBe(201)
    expect(calls.filter((call) => call.url.endsWith('/voices/add'))[0]!.files).toBe(2)
    expect(calls.some((call) => call.method === 'DELETE' && call.url.endsWith(`/voices/${oldVoice}`))).toBe(true)
  }, 30_000)

  it('traduz a recusa da chave e não cria arquivo', async () => {
    const avatar = await createAvatar()
    await addSample(avatar.id)
    ttsStatus = 401
    const res = await speak(avatar.id, 'Oi')
    expect(res.statusCode).toBe(401)
    expect(res.json().error).toContain('chave')
  })

  it('sem chave, explica onde colocar', async () => {
    const avatar = await createAvatar()
    await addSample(avatar.id)
    delete process.env.ELEVENLABS_API_KEY
    const res = await speak(avatar.id, 'Oi')
    expect(res.statusCode).toBe(400)
    expect(res.json().error).toContain('Configurações')
  })

  it('guarda a fala gravada no microfone como WAV e recusa o que não é áudio', async () => {
    const ok = await app.inject({
      method: 'POST',
      url: '/api/speech/recordings',
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
      payload: multipart('fala.webm', 'audio/webm', tone, { text: 'Primeira fala do vídeo' })
    })
    expect(ok.statusCode).toBe(201)
    const asset = (await app.inject({ method: 'GET', url: `/api/assets/${ok.json().assetId}` })).json()
    expect(asset).toMatchObject({ mime: 'audio/wav', tags: ['fala', 'gravada'], name: 'Fala gravada: Primeira fala do vídeo.wav' })

    const bad = await app.inject({
      method: 'POST',
      url: '/api/speech/recordings',
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
      payload: multipart('x.png', 'image/png', PNG)
    })
    expect(bad.statusCode).toBe(415)
  })

  it('a timeline guarda as falas, valida o áudio e solta o avatar removido', async () => {
    const content = (
      await app.inject({ method: 'POST', url: '/api/contents', payload: { title: 'Com falas', format: 'video' } })
    ).json()
    const avatar = await createAvatar('Dono')
    const recorded = (
      await app.inject({
        method: 'POST',
        url: '/api/speech/recordings',
        headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
        payload: multipart('fala.webm', 'audio/webm', tone)
      })
    ).json()
    const image = (
      await app.inject({
        method: 'POST',
        url: '/api/assets',
        headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
        payload: multipart('x.png', 'image/png', PNG)
      })
    ).json()

    const base = { clips: [], captions: [], overlays: [] }
    const line = { id: 'l1', text: 'Oi', assetId: recorded.assetId, start: 0, duration: recorded.durationSeconds }
    const wrong = await app.inject({
      method: 'PUT',
      url: `/api/contents/${content.id}/video`,
      payload: { ...base, narration: { avatarId: avatar.id, volume: 1, lines: [{ ...line, assetId: image.id }] } }
    })
    expect(wrong.statusCode).toBe(400)

    const saved = await app.inject({
      method: 'PUT',
      url: `/api/contents/${content.id}/video`,
      payload: { ...base, narration: { avatarId: avatar.id, volume: 0.8, lines: [line, { id: 'l2', text: 'Depois', assetId: null, start: 0, duration: 0 }] } }
    })
    expect(saved.statusCode).toBe(200)
    expect(saved.json().narration.lines).toHaveLength(2)

    await app.inject({ method: 'DELETE', url: `/api/avatars/${avatar.id}` })
    const after = (await app.inject({ method: 'GET', url: `/api/contents/${content.id}/video` })).json()
    expect(after.narration).toMatchObject({ avatarId: null, volume: 0.8 })
    expect(after.narration.lines[0].assetId).toBe(recorded.assetId)
  })
})
