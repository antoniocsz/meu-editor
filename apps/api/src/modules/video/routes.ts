import type { FastifyInstance } from 'fastify'
import type { VideoProjectInput } from '@saas/contracts'
import type { Db } from '../../storage'
import { getVideoProject, saveVideoProject, validateVideoProject } from './repository'

const clipSchema = {
  type: 'object',
  required: ['id', 'assetId', 'name', 'trimStart', 'trimEnd'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    assetId: { type: 'string' },
    name: { type: 'string' },
    trimStart: { type: 'number', minimum: 0 },
    trimEnd: { type: 'number', minimum: 0 },
    volume: { type: 'number', minimum: 0, maximum: 2 }
  }
}

const captionSchema = {
  type: 'object',
  required: ['id', 'text', 'start', 'end'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    text: { type: 'string' },
    start: { type: 'number', minimum: 0 },
    end: { type: 'number', minimum: 0 }
  }
}

const overlaySchema = {
  type: 'object',
  required: ['id', 'text', 'start', 'end', 'position'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    text: { type: 'string' },
    start: { type: 'number', minimum: 0 },
    end: { type: 'number', minimum: 0 },
    position: { type: 'string', enum: ['top', 'center', 'bottom'] }
  }
}

const bodySchema = {
  type: 'object',
  required: ['clips', 'captions', 'overlays'],
  additionalProperties: false,
  properties: {
    clips: { type: 'array', items: clipSchema },
    captions: { type: 'array', items: captionSchema },
    overlays: { type: 'array', items: overlaySchema },
    audioAssetId: { type: ['string', 'null'] },
    audioVolume: { type: 'number', minimum: 0, maximum: 2 },
    width: { type: 'integer', minimum: 64, maximum: 4096 },
    height: { type: 'integer', minimum: 64, maximum: 4096 }
  }
}

type ContentParams = { contentId: string }

export function registerVideoRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Params: ContentParams }>('/api/contents/:contentId/video', async (req) =>
    getVideoProject(db, req.params.contentId)
  )
  app.put<{ Params: ContentParams; Body: VideoProjectInput }>(
    '/api/contents/:contentId/video',
    { schema: { body: bodySchema } },
    async (req, reply) => {
      const issues = validateVideoProject(db, req.body)
      if (issues.length > 0) {
        reply.code(400)
        return { error: 'timeline inválida', details: issues }
      }
      return saveVideoProject(db, req.params.contentId, req.body)
    }
  )
}
