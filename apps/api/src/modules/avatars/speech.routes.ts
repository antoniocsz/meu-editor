import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { fileTypeFromBuffer } from 'file-type'
import {
  AvatarVoiceSchema,
  SpeakRequestSchema,
  VOICE_SAMPLE_LIMITS,
  type Avatar,
  type AvatarVoice,
  type AvatarVoiceInput,
  type SpeakRequest,
  type SpeechProviderInfo,
  type SpeechResult
} from '@saas/contracts'
import type { Db } from '../../storage'
import { assetFilePath, removeAssetFile, saveAssetBuffer } from '../../storage'
import { readAssetMetadata } from '../assets/metadata'
import { createAsset, getAssetFile } from '../assets/repository'
import { ALLOWED_MIMES } from '../assets/routes'
import { runFfmpeg } from '../transcription/audio'
import {
  SpeechError,
  cloneVoice,
  deleteVoice,
  elevenLabsKey,
  synthesize,
  type CloneSample,
  type SpeechFetch
} from './elevenlabs'
import { createOpenRouterSpeech, openRouterKey, type ReferenceClip } from './openrouter-speech'
import { getAvatar, getVoiceClone, samplesKey, setVoiceClone } from './repository'
import { convertVoice } from './voice'

export interface SpeechDeps {
  fetch?: SpeechFetch
}

/** Fala gravada mais curta que isto é engano de clique. */
const MIN_LINE_SECONDS = 0.5
/** Trecho da voz do avatar mandado ao OpenRouter: os serviços de clonagem pedem de 10 a 30 s. */
export const REFERENCE_SECONDS = 28
/**
 * Gravação com texto até esta duração vai inteira (cortar desalinharia o texto). Qwen e Seed 1.5
 * recusam referência acima de 30 s; mais longa, vale o caminho sem texto (cortado em 28 s).
 */
export const TRANSCRIBED_REFERENCE_MAX_SECONDS = 29
/**
 * Limpa a referência antes de clonar: corta o ronco grave, tira o chiado de fundo e nivela o
 * volume (gravação baixa ou estourada deixa o clone abafado ou metálico).
 */
export const REFERENCE_FILTER = 'highpass=f=70,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11'
const PREVIEW_TEXT = 'Oi! Esta é a voz que eu vou usar nos meus vídeos. Ficou boa?'

const providerName = (voice: AvatarVoice) => (voice.provider === 'openrouter' ? 'o OpenRouter' : 'a ElevenLabs')

function fail(reply: FastifyReply, code: number, error: string) {
  reply.code(code)
  return { error }
}

const excerpt = (text: string) => {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 40 ? `${clean.slice(0, 39)}…` : clean
}

export function speechProviders(): SpeechProviderInfo[] {
  const eleven = Boolean(elevenLabsKey())
  const router = Boolean(openRouterKey())
  return [
    {
      id: 'elevenlabs',
      name: 'ElevenLabs',
      available: eleven,
      ...(eleven ? {} : { reason: 'adicione a chave da ElevenLabs em Configurações' })
    },
    {
      id: 'openrouter',
      name: 'OpenRouter',
      available: router,
      ...(router ? {} : { reason: 'adicione a chave do OpenRouter em Configurações' })
    }
  ]
}

/** Junta as gravações num MP3 mono limpo (até 28 s sem texto): a voz de referência do OpenRouter. */
async function referenceFromSamples(db: Db, assetIds: string[], transcript: string | null): Promise<ReferenceClip> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'referencia-'))
  const output = path.join(dir, 'referencia.mp3')
  try {
    const inputs = assetIds.flatMap((id) => ['-i', assetFilePath(getAssetFile(db, id))])
    const joined = assetIds.map((_, index) => `[${index}:a]`).join('')
    await runFfmpeg([
      '-y', '-hide_banner', '-loglevel', 'error',
      ...inputs,
      '-filter_complex', `${joined}concat=n=${assetIds.length}:v=0:a=1[junto];[junto]${REFERENCE_FILTER}[voz]`,
      '-map', '[voz]',
      ...(transcript ? [] : ['-t', String(REFERENCE_SECONDS)]),
      '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', output
    ])
    return { data: fs.readFileSync(output), mime: 'audio/mpeg', transcript }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Qual gravação vira referência: a mais nova com o texto lido (o clone sai mais fiel com o texto),
 * senão todas juntas até 28 s (o Qwen recusa referência de 30 s ou mais).
 */
export function pickReference(samples: Avatar['voiceSamples']): { assetIds: string[]; transcript: string | null } {
  const transcribed = samples.filter(
    (sample) =>
      sample.transcript &&
      (sample.durationSeconds ?? 0) >= 5 &&
      (sample.durationSeconds ?? 0) <= TRANSCRIBED_REFERENCE_MAX_SECONDS
  )
  const best = transcribed.at(-1)
  if (best) return { assetIds: [best.assetId], transcript: best.transcript }
  return { assetIds: samples.map((sample) => sample.assetId), transcript: null }
}

/** MP3 das amostras para a clonagem: WAV de minutos passaria do limite de upload do serviço. */
async function samplesForCloning(db: Db, assetIds: string[]): Promise<CloneSample[]> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clone-'))
  try {
    const samples: CloneSample[] = []
    for (const [index, assetId] of assetIds.entries()) {
      const output = path.join(dir, `amostra-${index + 1}.mp3`)
      await runFfmpeg([
        '-y', '-hide_banner', '-loglevel', 'error',
        '-i', assetFilePath(getAssetFile(db, assetId)),
        '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', output
      ])
      samples.push({ name: `amostra-${index + 1}.mp3`, data: fs.readFileSync(output), mime: 'audio/mpeg' })
    }
    return samples
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

/** Salva o WAV da fala como áudio da Biblioteca e devolve id e duração. */
async function storeSpeech(db: Db, wav: Buffer, name: string, tags: string[]): Promise<SpeechResult & { tooShort?: boolean }> {
  const saved = saveAssetBuffer(wav, 'fala.wav')
  try {
    const metadata = await readAssetMetadata(assetFilePath(saved.fileName), wav, 'audio/wav')
    const duration = metadata.durationSeconds ?? 0
    if (duration < MIN_LINE_SECONDS) {
      removeAssetFile(saved.fileName)
      return { assetId: '', durationSeconds: duration, tooShort: true }
    }
    const asset = createAsset(db, {
      name,
      kind: 'audio',
      mime: 'audio/wav',
      size: saved.size,
      durationSeconds: duration,
      tags,
      fileName: saved.fileName
    })
    return { assetId: asset.id, durationSeconds: Number(duration.toFixed(3)) }
  } catch (err) {
    removeAssetFile(saved.fileName)
    throw err
  }
}

export function registerSpeechRoutes(app: FastifyInstance, db: Db, deps: SpeechDeps = {}) {
  const fetcher: SpeechFetch = deps.fetch ?? ((url, init) => fetch(url, init))
  // Uma clonagem por avatar de cada vez: falas geradas em sequência reaproveitam a mesma voz.
  const cloning = new Map<string, Promise<string>>()
  const openRouter = createOpenRouterSpeech(fetcher)
  // Trecho de referência por conjunto de gravações (refeito quando elas mudam).
  const references = new Map<string, Promise<ReferenceClip>>()

  function referenceFor(avatar: Avatar): Promise<ReferenceClip> | null {
    if (avatar.voiceSamples.length === 0) return null
    const pick = pickReference(avatar.voiceSamples)
    const key = pick.assetIds.join(',')
    let clip = references.get(key)
    if (!clip) {
      clip = referenceFromSamples(db, pick.assetIds, pick.transcript)
      clip.catch(() => references.delete(key))
      references.set(key, clip)
    }
    return clip
  }

  /** Áudio da fala (MP3 ou WAV) pelo serviço escolhido no avatar. */
  async function speakAs(avatar: Avatar, voice: AvatarVoice, text: string): Promise<Buffer> {
    if (voice.provider === 'openrouter') {
      if (!voice.model) throw new SpeechError('escolha o modelo de fala do OpenRouter em Avatares', 400)
      const reference = voice.voice ? null : await referenceFor(avatar)
      return openRouter.speak({ model: voice.model, text, voice: voice.voice, reference, style: voice.style })
    }
    const voiceId = await voiceIdFor(avatar.id)
    return synthesize(fetcher, voiceId, text)
  }

  async function voiceIdFor(avatarId: string): Promise<string> {
    const avatar = getAvatar(db, avatarId)
    if (avatar.voiceSamples.length === 0) {
      throw new SpeechError('grave a voz do avatar em Avatares antes de gerar falas', 400)
    }
    const key = samplesKey(avatar.voiceSamples)
    const current = getVoiceClone(db, avatarId)
    if (current && current.samplesKey === key) return current.voiceId

    const running = cloning.get(avatarId)
    if (running) return running
    const job = (async () => {
      const samples = await samplesForCloning(
        db,
        avatar.voiceSamples.map((sample) => sample.assetId)
      )
      const voiceId = await cloneVoice(fetcher, avatar.name, samples)
      setVoiceClone(db, avatarId, { provider: 'elevenlabs', voiceId, samplesKey: key, createdAt: new Date().toISOString() })
      if (current) void deleteVoice(fetcher, current.voiceId)
      return voiceId
    })()
    cloning.set(avatarId, job)
    try {
      return await job
    } finally {
      cloning.delete(avatarId)
    }
  }

  app.get('/api/speech/providers', async () => speechProviders())

  /** Modelos de fala do OpenRouter (sugeridos para português primeiro). */
  app.get('/api/speech/openrouter/models', async (_req, reply) => {
    try {
      return await openRouter.models()
    } catch (err) {
      if (err instanceof SpeechError) return fail(reply, err.status, err.message)
      throw err
    }
  })

  /**
   * Testa uma voz do OpenRouter sem salvar nada: devolve o WAV de uma frase curta. Aceita a voz
   * ainda não salva (`voice`), para ouvir antes de escolher.
   */
  app.post<{ Params: { id: string }; Body: { voice?: AvatarVoiceInput; text?: string } }>(
    '/api/avatars/:id/voice-preview',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: { voice: AvatarVoiceSchema, text: { type: 'string', minLength: 1, maxLength: 300 } }
        }
      }
    },
    async (req, reply) => {
      const avatar = getAvatar(db, req.params.id)
      const voice: AvatarVoice = req.body.voice ? { style: null, ...req.body.voice } : avatar.voice
      if (voice.provider !== 'openrouter') return fail(reply, 400, 'o teste de voz é para o OpenRouter')
      try {
        const audio = await speakAs(avatar, voice, req.body.text?.trim() || PREVIEW_TEXT)
        const converted = await convertVoice(audio)
        reply.header('content-type', 'audio/wav').header('cache-control', 'no-store')
        return reply.send(converted.wav)
      } catch (err) {
        if (err instanceof SpeechError) return fail(reply, err.status, err.message)
        throw err
      }
    }
  )

  /** Gera a fala com a voz clonada do avatar (clona antes, se as amostras mudaram). */
  app.post<{ Params: { id: string }; Body: SpeakRequest }>(
    '/api/avatars/:id/speak',
    { schema: { body: SpeakRequestSchema } },
    async (req, reply) => {
      const avatar = getAvatar(db, req.params.id)
      const text = req.body.text.trim()
      if (!text) return fail(reply, 400, 'escreva o texto da fala')
      try {
        const audio = await speakAs(avatar, avatar.voice, text)
        const converted = await convertVoice(audio)
        const result = await storeSpeech(db, converted.wav, `Fala de ${avatar.name}: ${excerpt(text)}.wav`, [
          'fala',
          'avatar'
        ])
        if (result.tooShort) return fail(reply, 502, `${providerName(avatar.voice)} devolveu um áudio vazio; tente de novo`)
        reply.code(201)
        return { assetId: result.assetId, durationSeconds: result.durationSeconds } satisfies SpeechResult
      } catch (err) {
        if (err instanceof SpeechError) return fail(reply, err.status, err.message)
        throw err
      }
    }
  )

  /** Fala gravada pelo próprio criador no microfone (ou arquivo de áudio). */
  app.post('/api/speech/recordings', async (req, reply) => {
    const data = await req.file()
    if (!data) return fail(reply, 400, 'arquivo obrigatório')
    const buffer = await data.toBuffer()
    const fields = data.fields as Record<string, { value?: unknown } | undefined>
    const text = typeof fields.text?.value === 'string' ? fields.text.value : ''

    const detected = await fileTypeFromBuffer(buffer)
    if (!detected || !ALLOWED_MIMES.has(detected.mime) || !/^(audio|video)\//.test(detected.mime)) {
      return fail(reply, 415, `envie uma gravação de áudio (recebido: ${detected?.mime ?? 'desconhecido'})`)
    }
    let converted: Awaited<ReturnType<typeof convertVoice>>
    try {
      converted = await convertVoice(buffer)
    } catch {
      return fail(reply, 422, 'não consegui ler o áudio deste arquivo; confira se ele tem som')
    }
    if (converted.meanDb !== null && converted.meanDb < VOICE_SAMPLE_LIMITS.silentMeanDb) {
      return fail(reply, 422, 'a gravação ficou quase sem som; confira o microfone escolhido')
    }
    const result = await storeSpeech(db, converted.wav, `Fala gravada: ${excerpt(text) || 'sem texto'}.wav`, [
      'fala',
      'gravada'
    ])
    if (result.tooShort) return fail(reply, 422, 'gravação curta demais; grave a fala inteira')
    if (result.durationSeconds > VOICE_SAMPLE_LIMITS.maxSeconds) {
      return fail(reply, 422, 'gravação longa demais; divida a fala em partes menores')
    }
    reply.code(201)
    return { assetId: result.assetId, durationSeconds: result.durationSeconds } satisfies SpeechResult
  })
}
