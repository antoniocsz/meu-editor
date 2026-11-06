import type { FastifyInstance } from 'fastify'
import { VideoProjectInputSchema, type VideoProjectInput } from '@saas/contracts'
import type { Db } from '../../storage'
import { getVideoProject, saveVideoProject, validateVideoProject } from './repository'

type ContentParams = { contentId: string }

export function registerVideoRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Params: ContentParams }>('/api/contents/:contentId/video', async (req) =>
    getVideoProject(db, req.params.contentId)
  )
  app.put<{ Params: ContentParams; Body: VideoProjectInput }>(
    '/api/contents/:contentId/video',
    { schema: { body: VideoProjectInputSchema } },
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
