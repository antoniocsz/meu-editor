import type { FastifyInstance } from 'fastify'
import { fileTypeFromBuffer } from 'file-type'
import type { AssetKind, AssetPatch } from '@saas/contracts'
import type { Db } from '../../storage'
import { assetFilePath, createAssetStream, removeAssetFile, saveAssetBuffer } from '../../storage'
import { readAssetMetadata } from './metadata'
import {
  createAsset,
  deleteAsset,
  getAsset,
  getAssetFile,
  inferKind,
  listAssets,
  updateAsset
} from './repository'

const KINDS: AssetKind[] = ['image', 'video', 'audio', 'thumbnail', 'document']

const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/wav',
  'audio/vnd.wave',
  'audio/ogg',
  'audio/webm',
  'application/pdf'
])

const PREVIEWABLE = /^(image|video|audio)\//i

const patchBody = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    name: { type: 'string', minLength: 1 },
    contentId: { type: ['string', 'null'] },
    kind: { type: 'string', enum: KINDS },
    tags: { type: 'array', items: { type: 'string' } }
  }
}

const listQuerySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    kind: { type: 'string' },
    tag: { type: 'string' },
    contentId: { type: 'string' },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
    offset: { type: 'integer', minimum: 0 }
  }
}

type IdParams = { id: string }

function field(fields: Record<string, unknown>, key: string) {
  const raw = fields[key] as { value?: unknown } | undefined
  return raw && typeof raw.value === 'string' ? raw.value : undefined
}

export function registerAssetsRoutes(app: FastifyInstance, db: Db) {
  app.get<{
    Querystring: { kind?: string; tag?: string; contentId?: string; limit?: number; offset?: number }
  }>(
    '/api/assets',
    { schema: { querystring: listQuerySchema } },
    async (req) => listAssets(db, req.query)
  )

  app.get<{ Params: IdParams }>('/api/assets/:id', async (req) => getAsset(db, req.params.id))

  app.get<{ Params: IdParams }>('/api/assets/:id/file', async (req, reply) => {
    const asset = getAsset(db, req.params.id)
    reply.type(asset.mime)
    reply.header('x-content-type-options', 'nosniff')
    reply.header(
      'content-disposition',
      `${PREVIEWABLE.test(asset.mime) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(asset.name)}`
    )
    if (asset.mime === 'image/svg+xml') {
      reply.header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'")
    }
    return reply.send(createAssetStream(getAssetFile(db, req.params.id)))
  })

  app.post('/api/assets', async (req, reply) => {
    const data = await req.file()
    if (!data) {
      reply.code(400)
      return { error: 'arquivo obrigatório' }
    }

    const buffer = await data.toBuffer()
    const fields = data.fields as Record<string, unknown>
    const rawKind = field(fields, 'kind')
    if (rawKind && !KINDS.includes(rawKind as AssetKind)) {
      reply.code(400)
      return { error: `kind inválido: ${rawKind}` }
    }

    // Nunca confie no MIME declarado: detecta o tipo real pelos bytes.
    const detected = await fileTypeFromBuffer(buffer)
    if (!detected || !ALLOWED_MIMES.has(detected.mime)) {
      reply.code(415)
      return {
        error: `tipo de arquivo não permitido: ${detected?.mime ?? 'desconhecido'} (envie imagem, vídeo, áudio ou PDF)`
      }
    }
    if (detected.mime.startsWith('image/') && rawKind === 'document') {
      reply.code(415)
      return { error: 'kind documento não combina com imagem' }
    }
    if (rawKind === 'thumbnail' && !detected.mime.startsWith('image/')) {
      reply.code(415)
      return { error: 'thumbnail precisa ser imagem' }
    }
    const tags = String(field(fields, 'tags') ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)

    const saved = saveAssetBuffer(buffer, data.filename)
    try {
      const metadata = await readAssetMetadata(assetFilePath(saved.fileName), buffer, detected.mime)
      const asset = createAsset(db, {
        contentId: field(fields, 'contentId') ?? null,
        name: field(fields, 'name') ?? data.filename,
        kind:
          rawKind === 'thumbnail' && detected.mime.startsWith('image/')
            ? 'thumbnail'
            : inferKind(detected.mime),
        mime: detected.mime,
        size: saved.size,
        width: metadata.width,
        height: metadata.height,
        durationSeconds: metadata.durationSeconds,
        tags,
        fileName: saved.fileName
      })
      reply.code(201)
      return asset
    } catch (err) {
      removeAssetFile(saved.fileName)
      throw err
    }
  })

  app.patch<{ Params: IdParams; Body: AssetPatch }>(
    '/api/assets/:id',
    { schema: { body: patchBody } },
    async (req) => updateAsset(db, req.params.id, req.body)
  )

  app.delete<{ Params: IdParams }>('/api/assets/:id', async (req, reply) => {
    const fileName = deleteAsset(db, req.params.id)
    removeAssetFile(fileName)
    reply.code(204)
  })
}
