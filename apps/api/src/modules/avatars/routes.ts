import type { FastifyInstance, FastifyReply } from 'fastify'
import { fileTypeFromBuffer } from 'file-type'
import {
  AvatarCreateSchema,
  AvatarPatchSchema,
  VOICE_SAMPLE_LIMITS,
  VOICE_TRANSCRIPT_MAX,
  type AvatarCreate,
  type AvatarPatch
} from '@saas/contracts'
import type { Db } from '../../storage'
import { assetFilePath, removeAssetFile, saveAssetBuffer } from '../../storage'
import { readAssetMetadata } from '../assets/metadata'
import { createAsset, deleteAsset } from '../assets/repository'
import { ALLOWED_MIMES } from '../assets/routes'
import {
  AvatarInputError,
  addVoiceSample,
  createAvatar,
  deleteAvatar,
  getAvatar,
  hasVoiceSample,
  listAvatars,
  updateAvatar
} from './repository'
import { convertVoice } from './voice'

type IdParams = { id: string }

const seconds = (value: number) => value.toFixed(1).replace('.', ',')

function fail(reply: FastifyReply, code: number, error: string) {
  reply.code(code)
  return { error }
}

export function registerAvatarRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/avatars', async () => listAvatars(db))

  app.get<{ Params: IdParams }>('/api/avatars/:id', async (req) => getAvatar(db, req.params.id))

  app.post<{ Body: AvatarCreate }>(
    '/api/avatars',
    { schema: { body: AvatarCreateSchema } },
    async (req, reply) => {
      if (!req.body.name.trim()) return fail(reply, 400, 'dê um nome ao avatar')
      reply.code(201)
      return createAvatar(db, req.body.name)
    }
  )

  app.patch<{ Params: IdParams; Body: AvatarPatch }>(
    '/api/avatars/:id',
    { schema: { body: AvatarPatchSchema } },
    async (req, reply) => {
      // O Fastify descarta campos desconhecidos; sobrando nada, não há o que mudar.
      const { name, imageAssetId, blinkAssetId, mouths, voice } = req.body
      if (
        name === undefined &&
        imageAssetId === undefined &&
        blinkAssetId === undefined &&
        mouths === undefined &&
        voice === undefined
      ) {
        return fail(reply, 400, 'nada para mudar: envie name, imageAssetId, blinkAssetId, mouths ou voice')
      }
      try {
        return updateAvatar(db, req.params.id, req.body)
      } catch (err) {
        if (err instanceof AvatarInputError) return fail(reply, 400, err.message)
        throw err
      }
    }
  )

  app.delete<{ Params: IdParams }>('/api/avatars/:id', async (req, reply) => {
    deleteAvatar(db, req.params.id)
    reply.code(204)
  })

  /**
   * Recebe uma gravação da voz, converte para WAV mono e guarda na Biblioteca ligada ao avatar.
   * Recusa o que não serve para clonar a voz: curta demais, longa demais ou quase sem som.
   */
  app.post<{ Params: IdParams }>('/api/avatars/:id/voice-samples', async (req, reply) => {
    const avatar = getAvatar(db, req.params.id)
    const data = await req.file()
    if (!data) return fail(reply, 400, 'arquivo obrigatório')
    const buffer = await data.toBuffer()
    // Texto lido (campo `text` antes do arquivo); ajuda a clonagem a acertar a voz.
    const fields = data.fields as Record<string, { value?: unknown } | undefined>
    const rawText = typeof fields.text?.value === 'string' ? fields.text.value.replace(/\s+/g, ' ').trim() : ''
    const transcript = rawText ? rawText.slice(0, VOICE_TRANSCRIPT_MAX) : null

    // O navegador grava em webm/ogg, que o detector chama de "video/webm": vale áudio ou vídeo.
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

    const saved = saveAssetBuffer(converted.wav, 'voz.wav')
    try {
      const metadata = await readAssetMetadata(assetFilePath(saved.fileName), converted.wav, 'audio/wav')
      const duration = metadata.durationSeconds ?? 0
      if (duration < VOICE_SAMPLE_LIMITS.minSeconds) {
        removeAssetFile(saved.fileName)
        return fail(reply, 422, `gravação curta demais (${seconds(duration)} s); grave pelo menos ${VOICE_SAMPLE_LIMITS.minSeconds} s`)
      }
      if (duration > VOICE_SAMPLE_LIMITS.maxSeconds) {
        removeAssetFile(saved.fileName)
        return fail(reply, 422, `gravação longa demais; cada amostra pode ter até ${VOICE_SAMPLE_LIMITS.maxSeconds / 60} minutos`)
      }
      if (converted.meanDb !== null && converted.meanDb < VOICE_SAMPLE_LIMITS.silentMeanDb) {
        removeAssetFile(saved.fileName)
        return fail(reply, 422, 'a gravação ficou quase sem som; confira se o microfone certo está escolhido e fale mais perto dele')
      }

      const position = avatar.voiceSamples.length + 1
      const asset = createAsset(db, {
        name: `Voz de ${avatar.name} ${position}.wav`,
        kind: 'audio',
        mime: 'audio/wav',
        size: saved.size,
        durationSeconds: metadata.durationSeconds,
        tags: ['voz', 'avatar'],
        fileName: saved.fileName
      })
      addVoiceSample(db, avatar.id, asset.id, transcript)
      reply.code(201)
      return getAvatar(db, avatar.id)
    } catch (err) {
      removeAssetFile(saved.fileName)
      throw err
    }
  })

  /** Apaga a amostra: ela foi gravada para este avatar, então sai também da Biblioteca. */
  app.delete<{ Params: IdParams & { assetId: string } }>(
    '/api/avatars/:id/voice-samples/:assetId',
    async (req, reply) => {
      getAvatar(db, req.params.id)
      if (!hasVoiceSample(db, req.params.id, req.params.assetId)) {
        return fail(reply, 404, 'esta gravação não é deste avatar')
      }
      removeAssetFile(deleteAsset(db, req.params.assetId))
      reply.code(204)
    }
  )
}
