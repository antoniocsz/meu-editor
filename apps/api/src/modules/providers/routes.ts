import type { FastifyInstance } from 'fastify'
import type { ImageGenerateInput } from '@saas/contracts'
import type { Db } from '../../storage'
import { generateImage, listProviders } from './image-providers'

const generateBody = {
  type: 'object',
  required: ['provider', 'prompt'],
  additionalProperties: false,
  properties: {
    provider: { type: 'string', enum: ['manual', 'openai', 'openrouter', 'gemini', 'comfyui'] },
    prompt: { type: 'string', minLength: 1 },
    contentId: { type: ['string', 'null'] },
    width: { type: 'integer', minimum: 64, maximum: 4096 },
    height: { type: 'integer', minimum: 64, maximum: 4096 }
  }
}

export function registerProviderRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/image-providers', async () => listProviders())

  app.post<{ Body: ImageGenerateInput }>(
    '/api/image-providers/generate',
    { schema: { body: generateBody } },
    async (req, reply) => {
      const result = await generateImage(db, req.body)
      if (result.status === 'done') {
        reply.code(201)
      } else if (result.status === 'unsupported') {
        reply.code(501)
      } else {
        reply.code(400)
      }
      return result
    }
  )
}
