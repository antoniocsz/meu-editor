import { fileTypeFromBuffer } from 'file-type'
import type { FastifyInstance } from 'fastify'
import {
  OPENVERSE_ID_PATTERN,
  OPENVERSE_KINDS,
  OpenverseImportSchema,
  type OpenverseImport,
  type OpenverseKind
} from '@saas/contracts'
import { assetFilePath, removeAssetFile, saveAssetBuffer, type Db } from '../../storage'
import { createAsset, inferKind } from '../assets/repository'
import { readAssetMetadata } from '../assets/metadata'
import { ALLOWED_MIMES } from '../assets/routes'
import {
  creditFrom,
  downloadPublicFile,
  OpenverseError,
  openverseDetail,
  searchOpenverse,
  thumbnailUrl,
  type FetchLike
} from './client'

export interface OpenverseDeps {
  fetch: FetchLike
}

const isKind = (value: unknown): value is OpenverseKind => OPENVERSE_KINDS.includes(value as OpenverseKind)

const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/vnd.wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm'
}

export function registerOpenverseRoutes(
  app: FastifyInstance,
  db: Db,
  deps: OpenverseDeps = { fetch: (url, init) => fetch(url, init) }
) {
  const fail = (reply: { code: (status: number) => unknown }, error: unknown) => {
    if (error instanceof OpenverseError) {
      reply.code(error.status)
      return { error: error.message }
    }
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      reply.code(504)
      return { error: 'O Openverse demorou demais para responder.' }
    }
    reply.code(502)
    return { error: 'Não foi possível falar com o Openverse. Confira a internet.' }
  }

  app.get<{ Querystring: { kind?: string; q?: string; page?: string; commercial?: string } }>(
    '/api/openverse/search',
    async (req, reply) => {
      const { kind, q, page, commercial } = req.query
      const query = (q ?? '').trim()
      if (!isKind(kind)) {
        reply.code(400)
        return { error: 'tipo inválido (image ou audio)' }
      }
      if (!query || query.length > 200) {
        reply.code(400)
        return { error: 'Digite o que procurar (até 200 letras).' }
      }
      try {
        return await searchOpenverse(deps.fetch, {
          kind,
          query,
          page: Math.min(Math.max(1, Number(page) || 1), 20),
          commercial: commercial !== '0'
        })
      } catch (error) {
        return fail(reply, error)
      }
    }
  )

  app.get<{ Params: { kind: string; id: string } }>('/api/openverse/:kind/:id/thumb', async (req, reply) => {
    const { kind, id } = req.params
    if (!isKind(kind) || !OPENVERSE_ID_PATTERN.test(id)) {
      reply.code(400)
      return { error: 'miniatura inválida' }
    }
    try {
      const buffer = await downloadPublicFile(deps.fetch, thumbnailUrl(kind, id), { maxBytes: 5 * 1024 * 1024, timeoutMs: 20_000 })
      const type = await fileTypeFromBuffer(buffer)
      if (!type?.mime.startsWith('image/')) {
        reply.code(502)
        return { error: 'miniatura indisponível' }
      }
      reply.header('content-type', type.mime).header('cache-control', 'private, max-age=86400')
      return reply.send(buffer)
    } catch (error) {
      return fail(reply, error)
    }
  })

  app.post<{ Body: OpenverseImport }>(
    '/api/openverse/import',
    { schema: { body: OpenverseImportSchema } },
    async (req, reply) => {
      const { kind, id, contentId } = req.body
      let buffer: Buffer
      let detail: Awaited<ReturnType<typeof openverseDetail>>
      try {
        // Só o id vem do cliente: o endereço do arquivo sai do próprio Openverse.
        detail = await openverseDetail(deps.fetch, kind, id)
        if (!detail.url) throw new OpenverseError('Esse arquivo não tem endereço para baixar.', 422)
        buffer = await downloadPublicFile(deps.fetch, detail.url)
      } catch (error) {
        return fail(reply, error)
      }

      const detected = await fileTypeFromBuffer(buffer)
      const expected = kind === 'image' ? 'image/' : 'audio/'
      if (!detected || !ALLOWED_MIMES.has(detected.mime) || !detected.mime.startsWith(expected)) {
        reply.code(415)
        return { error: `O arquivo baixado não é ${kind === 'image' ? 'uma imagem' : 'um áudio'} suportado (${detected?.mime ?? 'tipo desconhecido'}).` }
      }

      const credit = creditFrom(detail)
      const extension = EXTENSION[detected.mime] ?? detected.ext
      const saved = saveAssetBuffer(buffer, `openverse-${id}.${extension}`)
      try {
        const metadata = await readAssetMetadata(assetFilePath(saved.fileName), buffer, detected.mime)
        const asset = createAsset(db, {
          contentId: contentId ?? null,
          name: credit.title.slice(0, 120),
          kind: inferKind(detected.mime),
          mime: detected.mime,
          size: saved.size,
          width: metadata.width,
          height: metadata.height,
          durationSeconds: metadata.durationSeconds,
          credit,
          tags: ['openverse'],
          fileName: saved.fileName
        })
        reply.code(201)
        return asset
      } catch (error) {
        removeAssetFile(saved.fileName)
        throw error
      }
    }
  )
}
