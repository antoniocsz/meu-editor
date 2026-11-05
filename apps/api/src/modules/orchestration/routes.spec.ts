import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { Db } from '../../storage'
import { openDb } from '../../storage'
import { buildApp } from '../../server'
import { createBrand, createCampaign, createContent, createProduct } from '../studio/repository'
import { createScript } from '../writing/repository'

describe('orchestration api (mock)', () => {
  let app: FastifyInstance
  let db: Db
  let contentId: string
  const previous = process.env.ORCHESTRATOR

  beforeAll(async () => {
    process.env.ORCHESTRATOR = 'mock'
    db = openDb(':memory:')
    const brand = createBrand(db, { name: 'Marca', tone: 'direto' })
    const product = createProduct(db, { brandId: brand.id, name: 'Produto' })
    const campaign = createCampaign(db, { productId: product.id, name: 'Campanha' })
    contentId = createContent(db, { campaignId: campaign.id, title: 'Vídeo', format: 'video' }).id
    createScript(db, contentId, { hook: 'Hook', body: 'Corpo', cta: 'CTA' })
    app = buildApp({ db })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    db.close()
    if (previous === undefined) delete process.env.ORCHESTRATOR
    else process.env.ORCHESTRATOR = previous
  })

  it('lista apenas skills de conteúdo por default', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/agents/skills' })
    expect(res.statusCode).toBe(200)
    const skills = res.json() as Array<{ id: string; category: string }>
    expect(skills.some((skill) => skill.id === 'scriptwriter')).toBe(true)
    expect(skills.every((skill) => skill.category === 'content')).toBe(true)
  })

  it('filtra por categoria e aceita category=all', async () => {
    const content = await app.inject({ method: 'GET', url: '/api/agents/skills' })
    const all = await app.inject({ method: 'GET', url: '/api/agents/skills?category=all' })
    expect(all.statusCode).toBe(200)
    expect(all.json().length).toBeGreaterThanOrEqual(content.json().length)

    const dev = await app.inject({ method: 'GET', url: '/api/agents/skills?category=dev' })
    expect(dev.statusCode).toBe(200)
    expect(dev.json().every((skill: { category: string }) => skill.category === 'dev')).toBe(true)

    const invalid = await app.inject({ method: 'GET', url: '/api/agents/skills?category=outra' })
    expect(invalid.statusCode).toBe(400)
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

  it('passa o contexto da edição ao runner e grava só o prompt no histórico', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/agent-runs',
      payload: { contentId, skill: 'scriptwriter', prompt: 'melhore o hook', model: 'glm-5.3-flash' }
    })
    expect(res.statusCode).toBe(201)
    const run = res.json()
    expect(run.output).toContain('[contexto:')
    expect(run.prompt).toBe('melhore o hook')
    expect(run.prompt).not.toContain('Contexto da edição')

    const list = await app.inject({ method: 'GET', url: `/api/agent-runs?contentId=${contentId}` })
    expect(list.json()).toHaveLength(1)
    expect(list.json()[0].prompt).toBe('melhore o hook')
  })
})

describe('skills por categoria', () => {
  let dir: string

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-skills-'))
    const write = (id: string, frontmatter: string) => {
      fs.mkdirSync(path.join(dir, id))
      fs.writeFileSync(path.join(dir, id, 'SKILL.md'), `${frontmatter}\n# ${id}\n`)
    }
    write('roteiro', '---\nname: roteiro\ndescription: escreve roteiros\ncategory: content\n---')
    write('harness', '---\nname: harness\ndescription: opera o harness\ncategory: dev\n---')
    write('legado', '---\nname: legado\ndescription: sem categoria\n---')
  })

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('lê o category do frontmatter e usa content como default', async () => {
    const { listAgentSkills } = await import('./runner')

    expect(listAgentSkills({ dir }).map((skill) => [skill.id, skill.category])).toEqual([
      ['harness', 'dev'],
      ['legado', 'content'],
      ['roteiro', 'content']
    ])
    expect(listAgentSkills({ dir, category: 'dev' }).map((skill) => skill.id)).toEqual(['harness'])
    expect(listAgentSkills({ dir, category: 'content' }).map((skill) => skill.id)).toEqual([
      'legado',
      'roteiro'
    ])
  })
})

describe('prompt completo', () => {
  it('trunca o contexto com marcador e preserva o prompt do usuário', async () => {
    const { buildFullPrompt, CONTEXT_TRUNCATED_MARKER, MAX_FULL_PROMPT_CHARS } = await import('./runner')
    const prompt = 'p'.repeat(8000)
    const full = buildFullPrompt({
      instructions: '# Skill\ninstruções',
      prompt,
      context: 'c'.repeat(20000)
    })

    expect(full.length).toBeLessThanOrEqual(MAX_FULL_PROMPT_CHARS)
    expect(full).toContain(CONTEXT_TRUNCATED_MARKER)
    expect(full).toContain(prompt)
    expect(full.endsWith(`Pedido do usuário:\n${prompt}`)).toBe(true)
  })

  it('mantém o contexto inteiro quando cabe no limite', async () => {
    const { buildFullPrompt } = await import('./runner')
    const context = '## Edição\n- Título: vídeo de lançamento'
    const full = buildFullPrompt({ instructions: '# Skill', prompt: 'roteiro', context })

    expect(full).toContain(context)
    expect(full).not.toContain('contexto truncado')
  })

  it('omite o bloco de contexto quando não há contexto', async () => {
    const { buildFullPrompt } = await import('./runner')
    const full = buildFullPrompt({ instructions: '# Skill', prompt: 'roteiro' })

    expect(full).not.toContain('Contexto da edição')
    expect(full).toContain('Pedido do usuário:\nroteiro')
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
