import type { FastifyInstance } from 'fastify'
import type { AssetKind, AssetPatch } from '@saas/contracts'
import type { Db } from '../../storage'
import { createAssetStream, removeAssetFile, saveAssetBuffer } from '../../storage'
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

type IdParams = { id: string }

function field(fields: Record<string, unknown>, key: string) {
  const raw = fields[key] as { value?: unknown } | undefined
  return raw && typeof raw.value === 'string' ? raw.value : undefined
}

export function registerAssetsRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Querystring: { kind?: string; tag?: string; contentId?: string } }>(
    '/api/assets',
    async (req) => listAssets(db, req.query)
  )

  app.get<{ Params: IdParams }>('/api/assets/:id', async (req) => getAsset(db, req.params.id))

  app.get<{ Params: IdParams }>('/api/assets/:id/file', async (req, reply) => {
    const asset = getAsset(db, req.params.id)
    reply.type(asset.mime)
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
    const tags = String(field(fields, 'tags') ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)

    const saved = saveAssetBuffer(buffer, data.filename)
    try {
      const asset = createAsset(db, {
        contentId: field(fields, 'contentId') ?? null,
        name: field(fields, 'name') ?? data.filename,
        kind: (rawKind as AssetKind) ?? inferKind(data.mimetype),
        mime: data.mimetype,
        size: saved.size,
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
