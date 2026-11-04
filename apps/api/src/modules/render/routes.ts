import fs from 'node:fs'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import type { RenderFormat, RenderInput } from '@saas/contracts'
import type { Db } from '../../storage'
import {
  createRenderJob,
  getRenderJob,
  listRenderJobs
} from './repository'
import { executeRender, FORMATS } from './renderer'

const bodySchema = {
  type: 'object',
  required: ['format'],
  additionalProperties: false,
  properties: { format: { type: 'string', enum: Object.keys(FORMATS) } }
}

type IdParams = { id: string }
type ContentParams = { contentId: string }

export function registerRenderRoutes(app: FastifyInstance, db: Db) {
  app.post<{ Params: ContentParams; Body: RenderInput }>(
    '/api/contents/:contentId/render',
    { schema: { body: bodySchema } },
    async (req, reply) => {
      const job = createRenderJob(db, req.params.contentId, req.body.format as RenderFormat)
      await executeRender(db, job)
      const updated = getRenderJob(db, job.id)
      reply.code(updated.status === 'done' ? 200 : 202)
      return updated
    }
  )

  app.get<{ Querystring: { contentId?: string } }>('/api/render-jobs', async (req) =>
    listRenderJobs(db, req.query.contentId)
  )

  app.get<{ Params: IdParams }>('/api/render-jobs/:id', async (req) => getRenderJob(db, req.params.id))

  app.get<{ Params: IdParams }>('/api/render-jobs/:id/file', async (req, reply) => {
    const job = getRenderJob(db, req.params.id)
    if (job.status !== 'done' || !job.outputPath || !fs.existsSync(job.outputPath)) {
      reply.code(404)
      return { error: 'render não disponível' }
    }
    reply.type('video/mp4')
    return reply.send(fs.createReadStream(job.outputPath))
  })

  app.get<{ Params: IdParams }>('/api/render-jobs/:id/package', async (req, reply) => {
    const job = getRenderJob(db, req.params.id)
    if (!job.outputPath) {
      reply.code(404)
      return { error: 'pacote não disponível' }
    }
    const packagePath = path.join(path.dirname(job.outputPath), `${job.id}.json`)
    if (!fs.existsSync(packagePath)) {
      reply.code(404)
      return { error: 'pacote não disponível' }
    }
    reply.type('application/json')
    return reply.send(fs.createReadStream(packagePath))
  })
}
