import type { FastifyInstance } from 'fastify'
import {
  ThumbnailArtInputSchema,
  ThumbnailInputSchema,
  type ThumbnailArtInput,
  type ThumbnailInput
} from '@saas/contracts'
import type { Db } from '../../storage'
import {
  createThumbnail,
  deleteThumbnail,
  getThumbnail,
  listThumbnails,
  updateThumbnail
} from './thumbnails'
import { generateThumbnailArt } from './thumbnails-art'

const patchBody = { ...ThumbnailInputSchema, minProperties: 1 }

type IdParams = { id: string }
type ContentParams = { contentId: string }

export function registerThumbnailRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Params: ContentParams }>('/api/contents/:contentId/thumbnails', async (req) =>
    listThumbnails(db, req.params.contentId)
  )
  app.post<{ Params: ContentParams; Body: ThumbnailInput }>(
    '/api/contents/:contentId/thumbnails',
    { schema: { body: ThumbnailInputSchema } },
    async (req, reply) => {
      reply.code(201)
      return createThumbnail(db, req.params.contentId, req.body)
    }
  )
  app.post<{ Params: ContentParams; Body: ThumbnailArtInput }>(
    '/api/contents/:contentId/thumbnails/art',
    { schema: { body: ThumbnailArtInputSchema } },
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
