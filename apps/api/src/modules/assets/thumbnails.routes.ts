import type { FastifyInstance } from 'fastify'
import {
  ThumbnailArtInputSchema,
  ThumbnailInputSchema,
  ThumbnailPromptInputSchema,
  type ThumbnailArtInput,
  type ThumbnailInput,
  type ThumbnailPromptInput,
  type ThumbnailPromptResult
} from '@saas/contracts'
import type { Db } from '../../storage'
import {
  createThumbnail,
  deleteThumbnail,
  getThumbnail,
  listThumbnails,
  updateThumbnail
} from './thumbnails'
import { generateArtPrompt, generateThumbnailArt } from './thumbnails-art'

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
  app.post<{ Params: ContentParams; Body: ThumbnailPromptInput }>(
    '/api/contents/:contentId/thumbnails/art/prompt',
    { schema: { body: ThumbnailPromptInputSchema } },
    async (req, reply) => {
      const { prompt, feedback } = req.body
      if (prompt?.trim() && !feedback?.trim()) {
        reply.code(400)
        return { error: 'informe feedback para refinar' }
      }

      const outcome = await generateArtPrompt(db, req.params.contentId, req.body)
      if (outcome.status === 'error') {
        reply.code(502)
        return { error: outcome.message }
      }
      return { prompt: outcome.prompt, runId: outcome.runId } satisfies ThumbnailPromptResult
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
