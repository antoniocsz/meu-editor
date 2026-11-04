import type { FastifyInstance } from 'fastify'
import type { SceneInput, ScriptInput } from '@saas/contracts'
import type { Db } from '../../storage'
import {
  createScene,
  createScript,
  deleteScene,
  deleteScript,
  getScript,
  listScenes,
  listScripts,
  reorderScenes,
  updateScene,
  updateScript
} from './repository'

const scriptCreate = {
  type: 'object',
  additionalProperties: false,
  properties: {
    hook: { type: 'string' },
    body: { type: 'string' },
    cta: { type: 'string' },
    status: { type: 'string', enum: ['draft', 'review', 'approved'] }
  }
}

const scriptPatch = { ...scriptCreate, minProperties: 1 } as const

const sceneCreate = {
  type: 'object',
  required: ['title'],
  additionalProperties: false,
  properties: {
    title: { type: 'string', minLength: 1 },
    visual: { type: 'string' },
    dialogue: { type: 'string' },
    durationSeconds: { type: 'integer', minimum: 0 }
  }
}

const scenePatch = { ...sceneCreate, required: [], minProperties: 1 } as const

type IdParams = { id: string }
type ContentParams = { contentId: string }

export function registerWritingRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Params: ContentParams }>('/api/contents/:contentId/scripts', async (req) =>
    listScripts(db, req.params.contentId)
  )
  app.post<{ Params: ContentParams; Body: ScriptInput }>(
    '/api/contents/:contentId/scripts',
    { schema: { body: scriptCreate } },
    async (req, reply) => {
      reply.code(201)
      return createScript(db, req.params.contentId, req.body)
    }
  )
  app.get<{ Params: IdParams }>('/api/scripts/:id', async (req) => getScript(db, req.params.id))
  app.patch<{ Params: IdParams; Body: ScriptInput }>(
    '/api/scripts/:id',
    { schema: { body: scriptPatch } },
    async (req) => updateScript(db, req.params.id, req.body)
  )
  app.delete<{ Params: IdParams }>('/api/scripts/:id', async (req, reply) => {
    deleteScript(db, req.params.id)
    reply.code(204)
  })

  app.get<{ Params: ContentParams }>('/api/contents/:contentId/scenes', async (req) =>
    listScenes(db, req.params.contentId)
  )
  app.post<{ Params: ContentParams; Body: SceneInput }>(
    '/api/contents/:contentId/scenes',
    { schema: { body: sceneCreate } },
    async (req, reply) => {
      reply.code(201)
      return createScene(db, req.params.contentId, req.body)
    }
  )
  app.patch<{ Params: IdParams; Body: Partial<SceneInput> }>(
    '/api/scenes/:id',
    { schema: { body: scenePatch } },
    async (req) => updateScene(db, req.params.id, req.body)
  )
  app.delete<{ Params: IdParams }>('/api/scenes/:id', async (req, reply) => {
    deleteScene(db, req.params.id)
    reply.code(204)
  })
  app.put<{ Params: ContentParams; Body: { ids: string[] } }>(
    '/api/contents/:contentId/scenes/order',
    {
      schema: {
        body: {
          type: 'object',
          required: ['ids'],
          additionalProperties: false,
          properties: { ids: { type: 'array', items: { type: 'string' } } }
        }
      }
    },
    async (req) => reorderScenes(db, req.params.contentId, req.body.ids)
  )
}
