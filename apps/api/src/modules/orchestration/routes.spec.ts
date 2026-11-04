import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

describe('orchestration api (mock)', () => {
  let app: FastifyInstance
  const previous = process.env.ORCHESTRATOR

  beforeAll(async () => {
    process.env.ORCHESTRATOR = 'mock'
    app = buildApp({ db: openDb(':memory:') })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    if (previous === undefined) delete process.env.ORCHESTRATOR
    else process.env.ORCHESTRATOR = previous
  })

  it('lista skills do projeto', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/agents/skills' })
    expect(res.statusCode).toBe(200)
    const skills = res.json()
    expect(skills.some((s: { id: string }) => s.id === 'scriptwriter')).toBe(true)
  })

  it('executa skill e registra AgentRun', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/agent-runs',
      payload: { skill: 'scriptwriter', prompt: 'roteiro sobre café', model: 'glm-5.3-flash' }
    })
    expect(res.statusCode).toBe(201)
    expect(res.json().status).toBe('done')
    expect(res.json().output).toContain('[mock:scriptwriter:glm-5.3-flash]')

    const list = await app.inject({ method: 'GET', url: '/api/agent-runs' })
    expect(list.json()).toHaveLength(1)
  })

  it('rejeita skill desconhecida', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/agent-runs',
      payload: { skill: 'nao-existe', prompt: 'x' }
    })
    expect(res.statusCode).toBe(400)
  })
})
