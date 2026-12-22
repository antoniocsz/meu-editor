import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { isPortugueseVoice, portugueseVoices } from '@saas/contracts'
import { buildApp } from '../../server'
import { openDb, type Db } from '../../storage'
import { pcmToWav, pickFormat, sortModels, summarizeModel } from './openrouter-speech'

const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'openrouter-speech-'))
const previousDataDir = process.env.DATA_DIR
const previousKey = process.env.OPENROUTER_API_KEY
const ffmpeg = ffmpegPath as unknown as string

function audio(source: string, seconds: number, ext: string, codec: string): Buffer {
  const out = path.join(tempData, `fixture-${Math.random().toString(36).slice(2)}.${ext}`)
  execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `${source}:duration=${seconds}`, '-c:a', codec, out])
  return fs.readFileSync(out)
}

/** Duração de um áudio pelo FFmpeg (lê `Duration:` do log). */
function durationOf(data: Buffer, ext: string): number {
  const file = path.join(tempData, `medir-${Math.random().toString(36).slice(2)}.${ext}`)
  fs.writeFileSync(file, data)
  const log = spawnSync(ffmpeg, ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr
  const match = log.match(/Duration: (\d+):(\d+):([\d.]+)/)
  if (!match) return 0
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

const speech = (formats: string[], extra: Record<string, unknown> = {}) => ({
  type: 'speech',
  supported_parameters: { response_format: { type: 'enum', values: formats }, ...extra }
})
const voices = (values: string[]) => ({ voice: { type: 'enum', values } })
const clones = { type: 'audio', supported_inputs: { references: { type: 'integer', min: 1, max: 1 } } }

const CATALOG = {
  data: [
    { id: 'hexgrad/kokoro-82m', name: 'Kokoro 82M', input_modalities: [{ type: 'text' }], output_modalities: [speech(['mp3', 'pcm'], voices(['af_bella', 'pf_dora', 'pm_alex']))] },
    { id: 'fish-audio/s2.1-pro', name: 'Fish Audio: S2.1 Pro', description: 'Clona.', input_modalities: [{ type: 'text' }, clones], output_modalities: [speech(['mp3', 'pcm'], { voice: { type: 'unknown' } })] },
    { id: 'fish-audio/s2.1-pro-free:free', name: 'Fish grátis', input_modalities: [{ type: 'text' }, clones], output_modalities: [speech(['mp3'])] },
    { id: 'google/gemini-3.8-flash-tts', name: 'Gemini TTS', input_modalities: [{ type: 'text' }], output_modalities: [speech(['pcm', 'wav'], { ...voices(['Kore']), instructions: { type: 'unknown' } })] },
    { id: 'heygen/heygen-voice-1', name: 'HeyGen Voice', input_modalities: [{ type: 'text' }, clones], output_modalities: [speech(['pcm'], voices(['bram']))] },
    { id: 'microsoft/mai-voice-2.1', name: 'MAI Voice 2.1', input_modalities: [{ type: 'text' }], output_modalities: [speech(['mp3', 'pcm'], voices(['en-US-Harper:MAI-Voice-2.1', 'pt-PT-Raquel:MAI-Voice-2.1', 'pt-BR-Luana:MAI-Voice-2.1']))] },
    { id: 'openai/gpt-4o', name: 'Só texto', output_modalities: [{ type: 'text' }] }
  ]
}

type Call = { url: string; method: string; body?: Record<string, unknown> | undefined; auth?: string | undefined }
const calls: Call[] = []
let ttsStatus = 200
let ttsError: unknown = { error: { message: 'bad key', code: 401 } }
let mp3: Buffer
let pcm: Buffer

async function fakeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? 'GET'
  const headers = (init.headers ?? {}) as Record<string, string>
  const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined
  calls.push({ url, method, body, auth: headers.authorization })
  if (url === 'https://openrouter.ai/api/v1/audio/speech/models') return Response.json(CATALOG)
  if (url === 'https://openrouter.ai/api/v1/audio/speech' && method === 'POST') {
    if (ttsStatus !== 200) return Response.json(ttsError, { status: ttsStatus })
    const format = body?.response_format
    const data = format === 'pcm' ? pcm : mp3
    return new Response(new Uint8Array(data), { headers: { 'content-type': format === 'pcm' ? 'audio/pcm' : 'audio/mpeg' } })
  }
  throw new Error(`requisição inesperada: ${method} ${url}`)
}

const BOUNDARY = '----openrouter-test'
const multipart = (filename: string, mime: string, body: Buffer, text?: string) =>
  Buffer.concat([
    ...(text ? [Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="text"\r\n\r\n${text}\r\n`)] : []),
    Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`),
    body,
    Buffer.from(`\r\n--${BOUNDARY}--\r\n`)
  ])

describe('catálogo de fala do OpenRouter', () => {
  it('resume clonagem, vozes em português, formatos e sugeridos', () => {
    const models = sortModels(CATALOG.data.map(summarizeModel).filter((model) => model !== null))
    expect(models.map((model) => model.id)).toEqual([
      'fish-audio/s2.1-pro',
      'heygen/heygen-voice-1',
      'google/gemini-3.8-flash-tts',
      'microsoft/mai-voice-2.1',
      'hexgrad/kokoro-82m'
    ])
    const fish = models[0]!
    expect(fish).toMatchObject({ cloning: true, voices: [], formats: ['mp3', 'pcm'], recommended: true })
    const mai = models.find((model) => model.id === 'microsoft/mai-voice-2.1')!
    expect(mai.cloning).toBe(false)
    expect(mai.portugueseVoices).toEqual(['pt-BR-Luana:MAI-Voice-2.1', 'pt-PT-Raquel:MAI-Voice-2.1'])
    expect(models.find((model) => model.id === 'hexgrad/kokoro-82m')!.portugueseVoices).toEqual(['pf_dora', 'pm_alex'])
    expect(models.find((model) => model.id === 'google/gemini-3.8-flash-tts')).toMatchObject({ recommended: true, instructions: true })
    const fishWithTags = summarizeModel({
      id: 'fish-audio/s3-pro',
      output_modalities: [speech(['mp3'], { instructions: { type: 'unknown' } })]
    })
    // a instrução iria para dentro do texto e seria lida em voz alta
    expect(fishWithTags!.instructions).toBe(false)
  })

  it('reconhece vozes em português pelo nome', () => {
    for (const voice of ['flux-bianca-pt', 'qwen-audio-3.1-tts-flash-aurora_pt_br', 'pt-BR-Caio:MAI-Voice-2.1', 'pf_dora', 'multi_male_audiobookbrazilianportuguesemalevoice_v3']) {
      expect(isPortugueseVoice(voice), voice).toBe(true)
    }
    for (const voice of ['aura-2-neptune-en', 'flux-bram-nl', 'af_bella', 'Kore', 'multi_male_brad_pitt_p1']) {
      expect(isPortugueseVoice(voice), voice).toBe(false)
    }
    expect(portugueseVoices(['farol_pt', 'aurora_pt_br'])).toEqual(['aurora_pt_br', 'farol_pt'])
  })

  it('pede MP3, senão WAV, senão PCM; PCM ganha cabeçalho WAV de 24 kHz', () => {
    const base = { id: 'x', name: 'x', description: '', cloning: false, voices: [], portugueseVoices: [], recommended: false, instructions: false }
    expect(pickFormat({ ...base, formats: ['mp3', 'pcm'] })).toBe('mp3')
    expect(pickFormat({ ...base, formats: ['pcm', 'wav'] })).toBe('wav')
    expect(pickFormat({ ...base, formats: ['pcm'] })).toBe('pcm')
    const wav = pcmToWav(Buffer.alloc(48_000))
    expect(wav.subarray(0, 4).toString()).toBe('RIFF')
    expect(wav.readUInt32LE(24)).toBe(24_000)
    expect(wav.length).toBe(48_044)
  })
})

describe('falas do avatar pelo OpenRouter', () => {
  let app: FastifyInstance
  let db: Db
  let tone: Buffer

  beforeAll(async () => {
    process.env.DATA_DIR = tempData
    db = openDb(':memory:')
    app = buildApp({ db, speech: { fetch: fakeFetch } })
    await app.ready()
    tone = audio('sine=frequency=220', 4, 'webm', 'libopus')
    mp3 = audio('sine=frequency=330', 1.5, 'mp3', 'libmp3lame')
    // 2 s de PCM 16 bits mono a 44,1 kHz, a taxa do HeyGen (onda quadrada para ter volume)
    pcm = Buffer.alloc(44_100 * 2 * 2)
    for (let i = 0; i < pcm.length / 2; i += 1) pcm.writeInt16LE(Math.floor(i / 40) % 2 ? 8000 : -8000, i * 2)
  })

  beforeEach(() => {
    process.env.OPENROUTER_API_KEY = 'sk-or-teste'
    ttsStatus = 200
    calls.length = 0
  })

  afterAll(async () => {
    await app.close()
    process.env.DATA_DIR = previousDataDir
    if (previousKey === undefined) delete process.env.OPENROUTER_API_KEY
    else process.env.OPENROUTER_API_KEY = previousKey
    fs.rmSync(tempData, { recursive: true, force: true })
  })

  const createAvatar = async (name: string) =>
    (await app.inject({ method: 'POST', url: '/api/avatars', payload: { name } })).json()
  const addSample = (id: string, text?: string, audio = tone) =>
    app.inject({
      method: 'POST',
      url: `/api/avatars/${id}/voice-samples`,
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
      payload: multipart('voz.webm', 'audio/webm', audio, text)
    })
  const setVoice = (id: string, voice: unknown) =>
    app.inject({ method: 'PATCH', url: `/api/avatars/${id}`, payload: { voice } })
  const speak = (id: string, text: string) =>
    app.inject({ method: 'POST', url: `/api/avatars/${id}/speak`, payload: { text } })
  const ttsCalls = () => calls.filter((call) => call.url.endsWith('/audio/speech'))

  it('lista o OpenRouter entre os serviços pela chave', async () => {
    delete process.env.OPENROUTER_API_KEY
    const off = (await app.inject({ method: 'GET', url: '/api/speech/providers' })).json()
    expect(off.find((item: { id: string }) => item.id === 'openrouter')).toMatchObject({ available: false })
    process.env.OPENROUTER_API_KEY = 'sk-or-teste'
    const on = (await app.inject({ method: 'GET', url: '/api/speech/providers' })).json()
    expect(on.find((item: { id: string }) => item.id === 'openrouter')).toMatchObject({ name: 'OpenRouter', available: true })
  })

  it('devolve o catálogo resumido e guarda em cache', async () => {
    const first = await app.inject({ method: 'GET', url: '/api/speech/openrouter/models' })
    expect(first.statusCode).toBe(200)
    expect(first.json()[0]).toMatchObject({ id: 'fish-audio/s2.1-pro', cloning: true })
    await app.inject({ method: 'GET', url: '/api/speech/openrouter/models' })
    expect(calls.filter((call) => call.url.endsWith('/speech/models')).length).toBeLessThanOrEqual(1)
  })

  it('guarda a voz do avatar; avatar antigo continua na ElevenLabs', async () => {
    const avatar = await createAvatar('Guarda')
    expect(avatar.voice).toEqual({ provider: 'elevenlabs', model: null, voice: null, style: null })
    const missing = await setVoice(avatar.id, { provider: 'openrouter', model: null, voice: null })
    expect(missing.statusCode).toBe(400)
    expect(missing.json().error).toContain('modelo')
    const saved = await setVoice(avatar.id, { provider: 'openrouter', model: 'microsoft/mai-voice-2.1', voice: 'pt-BR-Luana:MAI-Voice-2.1' })
    expect(saved.statusCode).toBe(200)
    expect(saved.json().voice).toEqual({ provider: 'openrouter', model: 'microsoft/mai-voice-2.1', voice: 'pt-BR-Luana:MAI-Voice-2.1', style: null })
    const back = await setVoice(avatar.id, { provider: 'elevenlabs', model: 'qualquer', voice: 'x' })
    expect(back.json().voice).toEqual({ provider: 'elevenlabs', model: null, voice: null, style: null })
    const bad = await setVoice(avatar.id, { provider: 'outro', model: null, voice: null })
    expect(bad.statusCode).toBe(400)
  })

  it('clona mandando o trecho das gravações e salva a fala na Biblioteca', async () => {
    const avatar = await createAvatar('Clonado')
    await addSample(avatar.id)
    await addSample(avatar.id)
    await setVoice(avatar.id, { provider: 'openrouter', model: 'fish-audio/s2.1-pro', voice: null })

    const res = await speak(avatar.id, 'Oi, gente! Hoje tem dica nova.')
    expect(res.statusCode).toBe(201)
    expect(res.json().durationSeconds).toBeGreaterThan(1.3)

    const [call] = ttsCalls()
    expect(call!.auth).toBe('Bearer sk-or-teste')
    expect(call!.body).toMatchObject({ model: 'fish-audio/s2.1-pro', input: 'Oi, gente! Hoje tem dica nova.', response_format: 'mp3' })
    expect(call!.body).not.toHaveProperty('voice')
    const references = call!.body!.input_references as Array<{ type: string; input_audio: { data: string } }>
    expect(references).toHaveLength(1)
    expect(references[0]!.type).toBe('input_audio')
    const data = references[0]!.input_audio.data
    expect(data.startsWith('data:audio/mpeg;base64,')).toBe(true)
    // as duas gravações de 4 s juntas
    const seconds = durationOf(Buffer.from(data.split(',')[1]!, 'base64'), 'mp3')
    expect(seconds).toBeGreaterThan(7.5)
    expect(seconds).toBeLessThan(8.5)

    const asset = (await app.inject({ method: 'GET', url: `/api/assets/${res.json().assetId}` })).json()
    expect(asset).toMatchObject({ kind: 'audio', mime: 'audio/wav', tags: ['fala', 'avatar'] })
  })

  it('com texto lido, manda só a gravação mais nova com o texto, limpa e inteira', async () => {
    const avatar = await createAvatar('Com texto')
    await addSample(avatar.id)
    const long = audio('sine=frequency=200', 28.8, 'webm', 'libopus')
    const saved = (await addSample(avatar.id, '  E aí,   tudo certo? ', long)).json()
    expect(saved.voiceSamples.map((sample: { transcript: string | null }) => sample.transcript)).toEqual([null, 'E aí, tudo certo?'])
    await setVoice(avatar.id, { provider: 'openrouter', model: 'fish-audio/s2.1-pro', voice: null })

    expect((await speak(avatar.id, 'Oi.')).statusCode).toBe(201)
    const references = ttsCalls()[0]!.body!.input_references as Array<Record<string, unknown>>
    expect(references).toHaveLength(2)
    expect(references[1]).toEqual({ type: 'text', text: 'E aí, tudo certo?' })
    const clip = Buffer.from(String((references[0]!.input_audio as { data: string }).data).split(',')[1]!, 'base64')
    // só a gravação de 28,8 s, sem cortar em 28 s (o texto precisa casar com o áudio)
    expect(durationOf(clip, 'mp3')).toBeGreaterThan(28.5)
    expect(durationOf(clip, 'mp3')).toBeLessThan(29.1)
  }, 30_000)

  it('gravação com texto acima de 29 s não vai com o texto (Qwen e Seed recusam)', async () => {
    const avatar = await createAvatar('Texto longo')
    await addSample(avatar.id, 'Um texto lido bem comprido.', audio('sine=frequency=200', 36, 'webm', 'libopus'))
    await setVoice(avatar.id, { provider: 'openrouter', model: 'fish-audio/s2.1-pro', voice: null })

    expect((await speak(avatar.id, 'Oi.')).statusCode).toBe(201)
    const references = ttsCalls()[0]!.body!.input_references as Array<Record<string, unknown>>
    expect(references).toHaveLength(1)
    const clip = Buffer.from(String((references[0]!.input_audio as { data: string }).data).split(',')[1]!, 'base64')
    expect(durationOf(clip, 'mp3')).toBeLessThan(28.5)
  }, 30_000)

  it('usa a voz pronta sem referência e transforma PCM em áudio', async () => {
    const avatar = await createAvatar('Pronto')
    await setVoice(avatar.id, { provider: 'openrouter', model: 'heygen/heygen-voice-1', voice: 'bram' })
    const res = await speak(avatar.id, 'Bora lá.')
    expect(res.statusCode).toBe(201)
    expect(res.json().durationSeconds).toBeGreaterThan(1.9)
    expect(res.json().durationSeconds).toBeLessThan(2.1)
    const [call] = ttsCalls()
    expect(call!.body).toMatchObject({ model: 'heygen/heygen-voice-1', voice: 'bram', response_format: 'pcm' })
    expect(call!.body).not.toHaveProperty('input_references')
  })

  it('manda o jeito de falar só ao modelo que aceita instruções', async () => {
    const avatar = await createAvatar('Jeito')
    const style = 'Fale de um jeito natural, como numa conversa.'
    const gemini = await setVoice(avatar.id, { provider: 'openrouter', model: 'google/gemini-3.8-flash-tts', voice: 'Kore', style: `  ${style} ` })
    expect(gemini.json().voice.style).toBe(style)
    expect((await speak(avatar.id, 'Oi.')).statusCode).toBe(201)
    await setVoice(avatar.id, { provider: 'openrouter', model: 'microsoft/mai-voice-2.1', voice: 'pt-BR-Luana:MAI-Voice-2.1', style })
    expect((await speak(avatar.id, 'Oi.')).statusCode).toBe(201)
    const [first, second] = ttsCalls()
    expect(first!.body).toMatchObject({ model: 'google/gemini-3.8-flash-tts', instructions: style, response_format: 'wav' })
    expect(second!.body).not.toHaveProperty('instructions')
  })

  it('recusa modelo sem voz escolhida, sem gravações ou fora do catálogo', async () => {
    const avatar = await createAvatar('Sem voz')
    await setVoice(avatar.id, { provider: 'openrouter', model: 'microsoft/mai-voice-2.1', voice: null })
    const noVoice = await speak(avatar.id, 'Oi.')
    expect(noVoice.statusCode).toBe(400)
    expect(noVoice.json().error).toContain('escolha uma voz de MAI Voice 2.1')

    await setVoice(avatar.id, { provider: 'openrouter', model: 'fish-audio/s2.1-pro', voice: null })
    const noSamples = await speak(avatar.id, 'Oi.')
    expect(noSamples.statusCode).toBe(400)
    expect(noSamples.json().error).toContain('grave a voz')

    await setVoice(avatar.id, { provider: 'openrouter', model: 'sumiu/modelo', voice: 'x' })
    const gone = await speak(avatar.id, 'Oi.')
    expect(gone.statusCode).toBe(400)
    expect(gone.json().error).toContain('não está mais no OpenRouter')
    expect(ttsCalls()).toHaveLength(0)
  })

  it('traduz chave recusada, falta de créditos e falta de chave', async () => {
    const avatar = await createAvatar('Erros')
    await setVoice(avatar.id, { provider: 'openrouter', model: 'hexgrad/kokoro-82m', voice: 'pf_dora' })

    ttsStatus = 401
    const key = await speak(avatar.id, 'Oi.')
    expect(key.statusCode).toBe(401)
    expect(key.json().error).toContain('recusou a chave')

    ttsStatus = 402
    ttsError = { error: { message: 'Insufficient credits', code: 402 } }
    const credits = await speak(avatar.id, 'Oi.')
    expect(credits.statusCode).toBe(402)
    expect(credits.json().error).toContain('sem créditos')

    ttsStatus = 200
    delete process.env.OPENROUTER_API_KEY
    const noKey = await speak(avatar.id, 'Oi.')
    expect(noKey.statusCode).toBe(400)
    expect(noKey.json().error).toContain('chave do OpenRouter')
  })

  it('testa uma voz ainda não salva sem guardar nada', async () => {
    const avatar = await createAvatar('Teste')
    const before = (await app.inject({ method: 'GET', url: '/api/assets' })).json()
    const res = await app.inject({
      method: 'POST',
      url: `/api/avatars/${avatar.id}/voice-preview`,
      payload: { voice: { provider: 'openrouter', model: 'hexgrad/kokoro-82m', voice: 'pm_alex' } }
    })
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('audio/wav')
    expect(res.rawPayload.subarray(0, 4).toString()).toBe('RIFF')
    expect(ttsCalls()[0]!.body).toMatchObject({ voice: 'pm_alex', input: expect.stringContaining('Esta é a voz') })
    const after = (await app.inject({ method: 'GET', url: '/api/assets' })).json()
    expect(after).toEqual(before)
    expect((await app.inject({ method: 'GET', url: `/api/avatars/${avatar.id}` })).json().voice.provider).toBe('elevenlabs')

    const eleven = await app.inject({ method: 'POST', url: `/api/avatars/${avatar.id}/voice-preview`, payload: {} })
    expect(eleven.statusCode).toBe(400)
  })
})
