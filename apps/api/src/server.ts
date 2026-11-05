import Fastify, { type FastifyError } from 'fastify'
import multipart from '@fastify/multipart'
import { pathToFileURL } from 'node:url'
import { NotFoundError } from '@saas/contracts'
import type { Db } from './storage'
import { openDb } from './storage'
import { registerStudioRoutes } from './modules/studio/routes'
import { registerWritingRoutes } from './modules/writing/routes'
import { registerAssetsRoutes } from './modules/assets/routes'
import { registerThumbnailRoutes } from './modules/assets/thumbnails.routes'
import { registerOrchestrationRoutes } from './modules/orchestration/routes'
import { registerVideoRoutes } from './modules/video/routes'
import { registerRenderRoutes } from './modules/render/routes'
import { registerProviderRoutes } from './modules/providers/routes'

export interface BuildAppOptions {
  db?: Db
  dbPath?: string
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

function hostnameOf(value: string): string | null {
  try {
    return new URL(value.includes('://') ? value : `http://${value}`).hostname
  } catch {
    return null
  }
}

/** Host precisa ser loopback: bloqueia DNS rebinding. */
export function isLocalHost(host: string | undefined): boolean {
  if (!host) return false
  const hostname = hostnameOf(host)
  return hostname !== null && LOCAL_HOSTS.has(hostname)
}

/** Origin ausente é aceito (requests server-side); presente precisa ser local. */
export function isAllowedOrigin(origin: string | undefined): boolean {
  if (origin === undefined) return true
  const allowlist = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  if (allowlist.includes(origin)) return true
  const hostname = hostnameOf(origin)
  return hostname !== null && LOCAL_HOSTS.has(hostname)
}

export function buildApp(options: BuildAppOptions = {}) {
  const db = options.db ?? openDb(options.dbPath)
  const app = Fastify({ logger: false })

  app.setErrorHandler((err: FastifyError, _req, reply) => {
    if (err instanceof NotFoundError) {
      return reply.code(404).send({ error: err.message })
    }
    if (err.validation) {
      return reply.code(400).send({ error: err.message })
    }
    return reply.code(500).send({ error: 'erro interno' })
  })

  app.addHook('onRequest', async (req, reply) => {
    if (!isLocalHost(req.headers.host)) {
      return reply.code(403).send({ error: 'host não permitido' })
    }
    if (MUTATING_METHODS.has(req.method) && !isAllowedOrigin(req.headers.origin)) {
      return reply.code(403).send({ error: 'origem não permitida' })
    }
  })

  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('x-content-type-options', 'nosniff')
    reply.header('referrer-policy', 'no-referrer')
    reply.header('cross-origin-resource-policy', 'same-origin')
    return payload
  })

  app.get('/health', async () => ({ status: 'ok' }))
  app.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } })
  registerStudioRoutes(app, db)
  registerWritingRoutes(app, db)
  registerAssetsRoutes(app, db)
  registerThumbnailRoutes(app, db)
  registerOrchestrationRoutes(app, db)
  registerVideoRoutes(app, db)
  registerRenderRoutes(app, db)
  registerProviderRoutes(app, db)

  if (!options.db) {
    app.addHook('onClose', async () => {
      db.close()
    })
  }

  return app
}

const isMain = process.argv[1] ? import.meta.url === pathToFileURL(process.argv[1]).href : false

if (isMain) {
  const port = Number(process.env.PORT ?? 3000)
  buildApp()
    .listen({ port, host: '127.0.0.1' })
    .then(() => process.stdout.write(`API em http://127.0.0.1:${port}\n`))
}
