import type { FastifyInstance } from 'fastify'
import type { AgentModel, AgentRunInput, AgentSkillCategory } from '@saas/contracts'
import { AGENT_MODELS } from '@saas/contracts'
import type { Db } from '../../storage'
import { buildContentContext } from './context'
import { createAgentRun, listAgentRuns } from './repository'
import { listAgentSkills, runAgent } from './runner'

const bodySchema = {
  type: 'object',
  required: ['skill', 'prompt'],
  additionalProperties: false,
  properties: {
    contentId: { type: ['string', 'null'] },
    skill: { type: 'string', minLength: 1 },
    prompt: { type: 'string', minLength: 1 },
    model: { type: 'string', enum: Object.keys(AGENT_MODELS) }
  }
}

const listQuerySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    contentId: { type: 'string' },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
    offset: { type: 'integer', minimum: 0 }
  }
}

const skillsQuerySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    category: { type: 'string', enum: ['content', 'dev', 'all'] }
  }
}

export function registerOrchestrationRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Querystring: { category?: AgentSkillCategory | 'all' } }>(
    '/api/agents/skills',
    { schema: { querystring: skillsQuerySchema } },
    async (req) => {
      const category = req.query.category ?? 'content'
      return listAgentSkills(category === 'all' ? {} : { category })
    }
  )

  app.get<{ Querystring: { contentId?: string; limit?: number; offset?: number } }>(
    '/api/agent-runs',
    { schema: { querystring: listQuerySchema } },
    async (req) => listAgentRuns(db, req.query)
  )

  app.post<{ Body: AgentRunInput }>(
    '/api/agent-runs',
    { schema: { body: bodySchema } },
    async (req, reply) => {
      const input = req.body
      const skills = listAgentSkills()
      if (!skills.some((skill) => skill.id === input.skill)) {
        reply.code(400)
        return { error: `skill desconhecida: ${input.skill}` }
      }

      const model: AgentModel = input.model ?? 'glm-5.3-flash'
      const context = buildContentContext(db, input.contentId ?? null)
      const result = await runAgent({ skill: input.skill, prompt: input.prompt, model, context })
      const run = createAgentRun(db, {
        contentId: input.contentId ?? null,
        skill: input.skill,
        model,
        prompt: input.prompt,
        output: result.output,
        status: result.error ? 'error' : 'done',
        error: result.error
      })

      reply.code(result.error ? 502 : 201)
      return run
    }
  )
}
