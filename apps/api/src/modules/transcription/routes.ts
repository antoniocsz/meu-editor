import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import {
  TRANSCRIBE_MAX_SECONDS,
  TRANSCRIPTION_PROVIDER_IDS,
  type TranscribeInput,
  type TranscribeResult,
  type TranscriptionWord
} from '@saas/contracts'
import { assetFilePath, dataRoot, type Db } from '../../storage'
import { getAssetFile } from '../assets/repository'
import { probeHasAudio } from '../render/renderer'
import { getVideoProject } from '../video/repository'
import { detectSilences, extractTimelineAudio, timelineSeconds, type AudioSource } from './audio'
import { buildCaptions, normalizeWords, trimToSpeech } from './captions'
import { localStatus, startLocalInstall, transcribeLocal } from './local-engine'
import { listTranscriptionProviders, transcribeOpenAi } from './providers'

type ContentParams = { contentId: string }

const transcribeBody = {
  type: 'object',
  required: ['provider'],
  additionalProperties: false,
  properties: {
    provider: { type: 'string', enum: [...TRANSCRIPTION_PROVIDER_IDS] },
    language: { type: 'string', pattern: '^[a-z]{2}$' }
  }
}

type Engine = (file: string, language: string | undefined, seconds: number) => Promise<TranscriptionWord[]>

/** Pontos de troca para os testes: o motor real fica de fora deles. */
export interface TranscriptionDeps {
  probe: (file: string) => Promise<boolean>
  extract: typeof extractTimelineAudio
  silences: typeof detectSilences
  engines: Record<TranscribeInput['provider'], Engine>
}

const defaultDeps: TranscriptionDeps = {
  probe: probeHasAudio,
  extract: extractTimelineAudio,
  silences: detectSilences,
  engines: {
    openai: (file, language) => transcribeOpenAi(file, language),
    local: (file, language, seconds) => transcribeLocal(file, language, seconds)
  }
}

export function registerTranscriptionRoutes(
  app: FastifyInstance,
  db: Db,
  deps: TranscriptionDeps = defaultDeps
) {
  app.get('/api/transcription/providers', async () => listTranscriptionProviders())

  app.post('/api/transcription/local/install', async (_req, reply) => {
    void startLocalInstall()
    reply.code(202)
    return localStatus()
  })

  app.post<{ Params: ContentParams; Body: TranscribeInput }>(
    '/api/contents/:contentId/video/transcribe',
    { schema: { body: transcribeBody } },
    async (req, reply) => {
      const { provider, language } = req.body
      const project = getVideoProject(db, req.params.contentId)
      if (project.clips.length === 0) {
        reply.code(400)
        return { error: 'adicione um clipe à timeline e salve antes de gerar legendas' }
      }
      const seconds = timelineSeconds(project.clips)
      if (seconds > TRANSCRIBE_MAX_SECONDS) {
        reply.code(400)
        const minutes = TRANSCRIBE_MAX_SECONDS / 60
        return { error: `a timeline tem mais de ${minutes} minutos; encurte para gerar legendas` }
      }
      const info = listTranscriptionProviders().find((item) => item.id === provider)
      if (!info?.available) {
        reply.code(409)
        return { error: info?.reason ?? 'motor indisponível' }
      }

      const sources: AudioSource[] = await Promise.all(
        project.clips.map(async (clip) => {
          const file = assetFilePath(getAssetFile(db, clip.assetId))
          return { file, trimStart: clip.trimStart, trimEnd: clip.trimEnd, hasAudio: await deps.probe(file) }
        })
      )
      if (!sources.some((source) => source.hasAudio)) {
        reply.code(400)
        return { error: 'nenhum clipe da timeline tem áudio para transcrever' }
      }

      const workDir = path.join(dataRoot(), 'tmp', `transcribe-${randomUUID()}`)
      fs.mkdirSync(workDir, { recursive: true })
      try {
        const audio = path.join(workDir, provider === 'openai' ? 'audio.mp3' : 'audio.wav')
        await deps.extract(sources, audio, provider === 'openai' ? 'mp3' : 'wav')
        let words: TranscriptionWord[]
        try {
          words = await deps.engines[provider](audio, language, seconds)
        } catch (error) {
          req.log.warn({ err: error }, 'transcrição falhou')
          reply.code(502)
          return { error: error instanceof Error ? error.message : String(error) }
        }
        // Palavra depois do fim (sobra de silêncio) não vira legenda fora do vídeo.
        const silences = await deps.silences(audio).catch(() => [])
        const inside = trimToSpeech(normalizeWords(words), silences).filter((word) => word.start < seconds)
        const result: TranscribeResult = {
          provider,
          words: inside,
          captions: buildCaptions(inside).map((caption) => ({
            ...caption,
            end: Math.min(caption.end, seconds)
          })),
          durationSeconds: seconds
        }
        return result
      } finally {
        fs.rmSync(workDir, { recursive: true, force: true })
      }
    }
  )
}
