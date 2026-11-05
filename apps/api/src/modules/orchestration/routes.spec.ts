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

  it('pagina agent-runs com limit/offset', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/agent-runs',
      payload: { skill: 'scriptwriter', prompt: 'segundo roteiro', model: 'glm-5.3-flash' }
    })

    const firstPage = await app.inject({ method: 'GET', url: '/api/agent-runs?limit=1' })
    expect(firstPage.statusCode).toBe(200)
    expect(firstPage.json()).toHaveLength(1)

    const nextPage = await app.inject({ method: 'GET', url: '/api/agent-runs?limit=1&offset=1' })
    expect(nextPage.statusCode).toBe(200)
    expect(nextPage.json()[0].id).not.toBe(firstPage.json()[0].id)

    const invalid = await app.inject({ method: 'GET', url: '/api/agent-runs?limit=500' })
    expect(invalid.statusCode).toBe(400)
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

describe('runner safety', () => {
  it('não herda chaves de provider no ambiente do agente', async () => {
    const { safeEnv } = await import('./runner')
    process.env.OPENAI_API_KEY = 'sk-test'
    const env = safeEnv()
    expect(env.OPENAI_API_KEY).toBeUndefined()
    delete process.env.OPENAI_API_KEY
  })

  it('rejeita prompt acima do limite sem chamar a CLI', async () => {
    const { runAgent } = await import('./runner')
    const result = runAgent({ skill: 'scriptwriter', prompt: 'x'.repeat(9000), model: 'glm-5.3-flash' })
    expect(result.error).toMatch(/muito longo/)
  })

  it('remove o frontmatter da skill para não virar flag do CLI', async () => {
    const { readSkillInstructions } = await import('./runner')
    const instructions = readSkillInstructions('art-director')
    expect(instructions.startsWith('---')).toBe(false)
    expect(instructions).toContain('# Diretor de arte')
  })

  it('resolve um executável do OpenCode', async () => {
    const { resolveOpencodeBin } = await import('./runner')
    expect(typeof resolveOpencodeBin()).toBe('string')
  })
})
