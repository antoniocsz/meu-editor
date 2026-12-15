import Fastify, { type FastifyError } from 'fastify'
import multipart from '@fastify/multipart'
import fs from 'node:fs'
import path from 'node:path'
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
import { registerTranscriptionRoutes, type TranscriptionDeps } from './modules/transcription/routes'
import { registerBeatRoutes, type BeatDeps } from './modules/beats/routes'
import { registerOpenverseRoutes, type OpenverseDeps } from './modules/openverse/routes'
import { registerAvatarRoutes } from './modules/avatars/routes'
import { registerSpeechRoutes, type SpeechDeps } from './modules/avatars/speech.routes'
import { registerLipSyncRoutes, type LipSyncDeps } from './modules/lipsync/routes'

export interface BuildAppOptions {
  db?: Db
  dbPath?: string
  /** Motores de transcrição trocáveis nos testes. */
  transcription?: TranscriptionDeps
  /** Decodificação de áudio trocável nos testes de batidas. */
  beats?: BeatDeps
  /** Acesso à internet trocável nos testes do Openverse. */
  openverse?: OpenverseDeps
  speech?: SpeechDeps
  lipsync?: LipSyncDeps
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

/**
 * Carrega o `.env` mais próximo: diretório atual e pais, sem subir além da raiz do repo
 * (worktree tem `.git` como arquivo, por isso `existsSync` cobre os dois casos).
 * `process.loadEnvFile` (Node 22) não sobrescreve variável já presente no ambiente,
 * então CI e `OPENAI_API_KEY=... pnpm dev` continuam tendo precedência.
 */
export function loadEnv(startDir: string = process.cwd()): string | null {
  let dir = path.resolve(startDir)
  for (let depth = 0; depth < 8; depth++) {
    const file = path.join(dir, '.env')
    if (fs.existsSync(file)) {
      try {
        process.loadEnvFile(file)
        return file
      } catch {
        return null
      }
    }
    if (fs.existsSync(path.join(dir, '.git'))) return null
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
  return null
}

// Executa no import para valer também em `PORT`, lido pelo bloco principal antes de `buildApp()`.
// Vitest injeta o próprio ambiente: ler `.env` da máquina tornaria o teste dependente do host.
if (!process.env.VITEST) loadEnv()

export function buildApp(options: BuildAppOptions = {}) {
  const db = options.db ?? openDb(options.dbPath)
  const isTest = process.env.NODE_ENV === 'test'
  const logLevel = process.env.LOG_LEVEL ?? 'info'
  const app = Fastify({
    logger:
      isTest || logLevel === 'silent'
        ? false
        : {
          level: logLevel,
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'res.headers["set-cookie"]'
            ],
            censor: '[redacted]'
          }
        }
  })

  app.setErrorHandler((err: FastifyError, req, reply) => {
    if (err instanceof NotFoundError) {
      return reply.code(404).send({ error: err.message })
    }
    if (err.validation) {
      return reply.code(400).send({ error: err.message })
    }

    // 413/415 e outros erros de transporte já vêm com status 4xx: preserva.
    const statusCode =
      typeof err.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 500
        ? err.statusCode
        : 500

    if (statusCode >= 500) {
      req.log.error({ err }, 'erro não tratado')
    } else {
      req.log.warn({ statusCode, message: err.message }, 'requisição rejeitada')
    }

    return reply
      .code(statusCode)
      .send({ error: statusCode >= 500 ? 'erro interno' : err.message })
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
  registerTranscriptionRoutes(app, db, options.transcription)
  registerBeatRoutes(app, db, options.beats)
  registerOpenverseRoutes(app, db, options.openverse)
  registerAvatarRoutes(app, db)
  registerSpeechRoutes(app, db, options.speech)
  registerLipSyncRoutes(app, db, options.lipsync)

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
