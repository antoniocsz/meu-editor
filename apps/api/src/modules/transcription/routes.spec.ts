import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb, type Db } from '../../storage'
import type { TranscriptionDeps } from './routes'
import { dtwPreset, localStatus, parseWhisperJson, startLocalInstall } from './local-engine'
import { buildExtractArgs, parseSilences } from './audio'

const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'transcribe-'))
const KEY_VAR = 'OPENAI_API_KEY'
const previousDataDir = process.env.DATA_DIR
const previousKey = process.env[KEY_VAR]

describe('transcription api', () => {
  let app: FastifyInstance
  let db: Db
  let contentId: string
  const extract = vi.fn<TranscriptionDeps['extract']>(async (_sources, output) => {
    fs.writeFileSync(output, 'audio')
  })
  const openai = vi.fn<TranscriptionDeps['engines']['openai']>()
  const silences = vi.fn<TranscriptionDeps['silences']>(async () => [{ start: 0, end: 2.05 }])
  const probe = vi.fn<TranscriptionDeps['probe']>(async (file) => !file.includes('mudo'))

  beforeAll(async () => {
    process.env.DATA_DIR = tempData
    delete process.env.OPENAI_API_KEY
    db = openDb(':memory:')
    app = buildApp({ db, transcription: { probe, extract, silences, engines: { openai, local: vi.fn() } } })
    await app.ready()

    const at = new Date().toISOString()
    const insert = db.prepare(
      `INSERT INTO assets (id, content_id, name, kind, mime, size, width, height, duration_seconds, tags_json, file_name, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    insert.run('a1', null, 'Fala', 'video', 'video/mp4', 10, 1080, 1920, 10, '[]', 'fala.mp4', at, at)
    insert.run('a2', null, 'B-roll', 'video', 'video/mp4', 10, 1080, 1920, 10, '[]', 'mudo.mp4', at, at)
    const content = await app.inject({
      method: 'POST',
      url: '/api/contents',
      payload: { title: 'Vídeo', format: 'video' }
    })
    contentId = content.json().id
  })

  afterEach(() => {
    delete process.env.OPENAI_API_KEY
    vi.clearAllMocks()
  })

  afterAll(async () => {
    await app.close()
    process.env.DATA_DIR = previousDataDir
    if (previousKey) process.env[KEY_VAR] = previousKey
    fs.rmSync(tempData, { recursive: true, force: true })
  })

  const saveTimeline = (clips: Record<string, unknown>[]) =>
    app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload: { clips, captions: [], overlays: [] }
    })

  const transcribe = (payload: Record<string, string>) =>
    app.inject({ method: 'POST', url: `/api/contents/${contentId}/video/transcribe`, payload })

  it('lista os motores com o estado do motor local', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/transcription/providers' })
    expect(res.statusCode).toBe(200)
    const [openaiInfo, local] = res.json()
    expect(openaiInfo).toMatchObject({ id: 'openai', available: false })
    expect(local).toMatchObject({ id: 'local', available: false })
    expect(local.local.downloadBytes).toBeGreaterThan(0)
  })

  it('pede clipe na timeline antes de transcrever', async () => {
    process.env.OPENAI_API_KEY = 'sk-test'
    const res = await transcribe({ provider: 'openai' })
    expect(res.statusCode).toBe(400)
    expect(res.json().error).toMatch(/clipe/)
  })

  it('recusa motor indisponível e corpo inválido', async () => {
    await saveTimeline([{ id: 'c1', assetId: 'a1', name: 'Fala', trimStart: 0, trimEnd: 4 }])
    expect((await transcribe({ provider: 'openai' })).statusCode).toBe(409)
    expect((await transcribe({ provider: 'local' })).statusCode).toBe(409)
    expect((await transcribe({ provider: 'outro' })).statusCode).toBe(400)
    expect((await transcribe({ provider: 'openai', language: 'português' })).statusCode).toBe(400)
  })

  it('monta o áudio na ordem da timeline e devolve legendas no tempo do vídeo', async () => {
    process.env.OPENAI_API_KEY = 'sk-test'
    await saveTimeline([
      { id: 'c1', assetId: 'a2', name: 'B-roll', trimStart: 1, trimEnd: 3 },
      { id: 'c2', assetId: 'a1', name: 'Fala', trimStart: 2, trimEnd: 6 }
    ])
    openai.mockResolvedValue([
      { text: 'Olá,', start: 1.2, end: 2.4 },
      { text: 'tudo', start: 2.5, end: 2.8 },
      { text: 'bem?', start: 2.8, end: 3.2 },
      { text: 'Fim.', start: 4, end: 4.4 },
      { text: 'sobra', start: 6.5, end: 7 }
    ])

    const res = await transcribe({ provider: 'openai', language: 'pt' })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.durationSeconds).toBe(6)
    expect(body.captions.map((caption: { text: string }) => caption.text)).toEqual(['Olá, tudo bem?', 'Fim.'])
    // O início da primeira palavra vai para o fim do silêncio (clipe mudo).
    expect(body.captions[0]).toMatchObject({ start: 2.05, end: 3.2 })
    expect(body.words).toHaveLength(4)

    const [sources, output, target] = extract.mock.calls[0]!
    expect(target).toBe('mp3')
    expect(path.basename(output)).toBe('audio.mp3')
    expect(sources.map((source) => [path.basename(source.file), source.trimStart, source.trimEnd, source.hasAudio])).toEqual([
      ['mudo.mp4', 1, 3, false],
      ['fala.mp4', 2, 6, true]
    ])
    expect(openai).toHaveBeenCalledWith(output, 'pt', 6)
    // A pasta de trabalho some depois da transcrição.
    expect(fs.existsSync(path.dirname(output))).toBe(false)
  })

  it('erro do motor vira 502 com a mensagem', async () => {
    process.env.OPENAI_API_KEY = 'sk-test'
    openai.mockRejectedValue(new Error('OpenAI respondeu 401: chave inválida'))
    const res = await transcribe({ provider: 'openai' })
    expect(res.statusCode).toBe(502)
    expect(res.json().error).toMatch(/401/)
  })

  it('timeline sem áudio não chama o motor', async () => {
    process.env.OPENAI_API_KEY = 'sk-test'
    await saveTimeline([{ id: 'c1', assetId: 'a2', name: 'B-roll', trimStart: 0, trimEnd: 3 }])
    const res = await transcribe({ provider: 'openai' })
    expect(res.statusCode).toBe(400)
    expect(res.json().error).toMatch(/áudio/)
    expect(openai).not.toHaveBeenCalled()
  })
})

describe('motor local', () => {
  it('download com hash errado não instala nada', async () => {
    process.env.DATA_DIR = tempData
    const fetcher = vi.fn(async () => new Response('não é o arquivo certo'))
    await startLocalInstall(fetcher)
    const status = localStatus()
    if (process.platform === 'win32' && process.arch === 'x64') {
      expect(fetcher).toHaveBeenCalledTimes(1)
      expect(status).toMatchObject({ state: 'error' })
      expect(status.message).toMatch(/não confere/)
    } else {
      expect(status.state).toBe('error')
    }
    const files = fs.existsSync(path.join(tempData, 'whisper')) ? fs.readdirSync(path.join(tempData, 'whisper')) : []
    expect(files.filter((name) => name.endsWith('.part') || name.endsWith('.zip') || name.endsWith('.bin'))).toEqual([])
    process.env.DATA_DIR = previousDataDir
  })

  it('lê o JSON do whisper-cli e descarta marcações que não são fala', () => {
    const raw = JSON.stringify({
      transcription: [
        { offsets: { from: 0, to: 320 }, text: ' Olá' },
        { offsets: { from: 320, to: 400 }, text: '[Música]' },
        { offsets: { from: 400, to: 900 }, text: ' mundo' }
      ]
    })
    expect(parseWhisperJson(raw)).toEqual([
      { text: ' Olá', start: 0, end: 0.32 },
      { text: ' mundo', start: 0.4, end: 0.9 }
    ])
  })
})

describe('JSON completo do whisper-cli (DTW)', () => {
  it('monta palavras pelos tokens, com o texto do segmento e o tempo do DTW', () => {
    const raw = JSON.stringify({
      transcription: [
        {
          offsets: { from: 0, to: 4000 },
          text: ' Começa no roteiro.',
          tokens: [
            { text: '[_BEG_]', t_dtw: -1 },
            { text: ' Come', t_dtw: 240 },
            { text: '\ufffd', t_dtw: 260 },
            { text: 'a', t_dtw: 270 },
            { text: ' no', t_dtw: 300 },
            { text: ' rot', t_dtw: 320 },
            { text: 'eiro', t_dtw: 340 },
            { text: '.', t_dtw: 360 }
          ]
        },
        { offsets: { from: 4000, to: 5000 }, text: ' [Música]', tokens: [{ text: ' [Música]', t_dtw: 410 }] }
      ]
    })
    expect(parseWhisperJson(raw)).toEqual([
      { text: 'Começa', start: 2.25, end: 2.85 },
      { text: 'no', start: 2.85, end: 3.05 },
      { text: 'roteiro.', start: 3.05, end: 4 }
    ])
  })

  it('escolhe a predefinição de DTW pelo nome do modelo', () => {
    expect(dtwPreset('/x/ggml-small-q5_1.bin')).toBe('small')
    expect(dtwPreset('C:\\w\\ggml-base.en.bin')).toBe('base.en')
    expect(dtwPreset('/x/ggml-large-v3-turbo-q5_0.bin')).toBe('large-v3-turbo')
    expect(dtwPreset('/x/meu-modelo.bin')).toBeNull()
  })
})

describe('buildExtractArgs', () => {
  it('corta cada clipe, põe silêncio no clipe mudo e concatena', () => {
    const args = buildExtractArgs(
      [
        { file: 'a.mp4', trimStart: 1, trimEnd: 3, hasAudio: true },
        { file: 'b.mp4', trimStart: 0, trimEnd: 2.5, hasAudio: false }
      ],
      'out.wav',
      'wav'
    )
    expect(args.filter((arg, index) => args[index - 1] === '-i')).toEqual(['a.mp4'])
    const filter = args[args.indexOf('-filter_complex') + 1]!
    expect(filter).toContain('[0:a]atrim=start=1:end=3')
    expect(filter).toContain('anullsrc=r=16000:cl=mono:d=2.5')
    expect(filter).toContain('[a0][a1]concat=n=2:v=0:a=1[out]')
    expect(args.at(-1)).toBe('out.wav')
    expect(args).toContain('pcm_s16le')
    expect(buildExtractArgs([{ file: 'a.mp4', trimStart: 0, trimEnd: 1, hasAudio: true }], 'o.mp3', 'mp3')).toContain(
      'libmp3lame'
    )
  })
})

describe('parseSilences', () => {
  it('lê pares de início e fim do silencedetect', () => {
    const log = [
      '[silencedetect @ 0x1] silence_start: -0.002',
      '[silencedetect @ 0x1] silence_end: 2.01 | silence_duration: 2.01',
      '[silencedetect @ 0x1] silence_start: 7.5',
      '[silencedetect @ 0x1] silence_end: 8.25 | silence_duration: 0.75',
      '[silencedetect @ 0x1] silence_start: 19.9'
    ].join('\n')
    expect(parseSilences(log)).toEqual([
      { start: 0, end: 2.01 },
      { start: 7.5, end: 8.25 }
    ])
  })
})
