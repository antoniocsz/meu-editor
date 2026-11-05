import type { FastifyInstance } from 'fastify'
import { AGENT_MODELS } from '@saas/contracts'
import type { ThumbnailArtInput, ThumbnailInput } from '@saas/contracts'
import type { Db } from '../../storage'
import {
  createThumbnail,
  deleteThumbnail,
  getThumbnail,
  listThumbnails,
  updateThumbnail
} from './thumbnails'
import { generateThumbnailArt } from './thumbnails-art'

const configSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    backgroundAssetId: { type: ['string', 'null'] },
    backgroundColor: { type: 'string' },
    title: { type: 'string' },
    subtitle: { type: 'string' },
    titleColor: { type: 'string' },
    subtitleColor: { type: 'string' },
    titleSize: { type: 'number', minimum: 8, maximum: 200 },
    subtitleSize: { type: 'number', minimum: 8, maximum: 160 },
    overlay: { type: 'number', minimum: 0, maximum: 0.9 }
  }
}

const createBody = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    width: { type: 'integer', minimum: 64, maximum: 4096 },
    height: { type: 'integer', minimum: 64, maximum: 4096 },
    config: configSchema
  }
}

const patchBody = { ...createBody, minProperties: 1 } as const

const artBody = {
  type: 'object',
  required: ['provider'],
  additionalProperties: false,
  properties: {
    idea: { type: 'string', maxLength: 2000 },
    provider: { type: 'string', enum: ['manual', 'openai', 'gemini', 'comfyui'] },
    model: { type: 'string', enum: Object.keys(AGENT_MODELS) },
    width: { type: 'integer', minimum: 64, maximum: 4096 },
    height: { type: 'integer', minimum: 64, maximum: 4096 }
  }
}

type IdParams = { id: string }
type ContentParams = { contentId: string }

export function registerThumbnailRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Params: ContentParams }>('/api/contents/:contentId/thumbnails', async (req) =>
    listThumbnails(db, req.params.contentId)
  )
  app.post<{ Params: ContentParams; Body: ThumbnailInput }>(
    '/api/contents/:contentId/thumbnails',
    { schema: { body: createBody } },
    async (req, reply) => {
      reply.code(201)
      return createThumbnail(db, req.params.contentId, req.body)
    }
  )
  app.post<{ Params: ContentParams; Body: ThumbnailArtInput }>(
    '/api/contents/:contentId/thumbnails/art',
    { schema: { body: artBody } },
    async (req, reply) => {
      const result = await generateThumbnailArt(db, req.params.contentId, req.body)
      reply.code(result.status === 'done' ? 201 : result.status === 'unsupported' ? 501 : 502)
      return result
    }
  )

  app.get<{ Params: IdParams }>('/api/thumbnails/:id', async (req) => getThumbnail(db, req.params.id))
  app.patch<{ Params: IdParams; Body: ThumbnailInput }>(
    '/api/thumbnails/:id',
    { schema: { body: patchBody } },
    async (req) => updateThumbnail(db, req.params.id, req.body)
  )
  app.delete<{ Params: IdParams }>('/api/thumbnails/:id', async (req, reply) => {
    deleteThumbnail(db, req.params.id)
    reply.code(204)
  })
}
