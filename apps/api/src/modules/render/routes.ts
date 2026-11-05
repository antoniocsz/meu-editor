import fs from 'node:fs'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import type { RenderFormat, RenderInput } from '@saas/contracts'
import type { Db } from '../../storage'
import {
  createRenderJob,
  findActiveRenderJob,
  getRenderJob,
  listRenderJobs,
  recoverInterruptedJobs
} from './repository'
import { RenderQueue } from './queue'
import { cleanupOrphanExports, FORMATS } from './renderer'

const bodySchema = {
  type: 'object',
  required: ['format'],
  additionalProperties: false,
  properties: { format: { type: 'string', enum: Object.keys(FORMATS) } }
}

type IdParams = { id: string }
type ContentParams = { contentId: string }

export function registerRenderRoutes(app: FastifyInstance, db: Db) {
  const queue = new RenderQueue(db, {
    concurrency: Number(process.env.RENDER_CONCURRENCY ?? 1),
    timeoutMs: Number(process.env.RENDER_TIMEOUT_MS ?? 5 * 60_000)
  })

  // Jobs de uma execução anterior não têm processo dono: falham explicitamente.
  recoverInterruptedJobs(db)
  // Exports de conteúdos já removidos não têm mais como ser baixados.
  cleanupOrphanExports(db)

  app.addHook('onClose', async () => {
    await queue.shutdown()
  })

  app.post<{ Params: ContentParams; Body: RenderInput }>(
    '/api/contents/:contentId/render',
    { schema: { body: bodySchema } },
    async (req, reply) => {
      const format = req.body.format as RenderFormat
      const active = findActiveRenderJob(db, req.params.contentId, format)
      if (active) {
        reply.code(202)
        return active
      }
      const job = createRenderJob(db, req.params.contentId, format)
      queue.enqueue(job)
      reply.code(202)
      reply.header('location', `/api/render-jobs/${job.id}`)
      return job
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
