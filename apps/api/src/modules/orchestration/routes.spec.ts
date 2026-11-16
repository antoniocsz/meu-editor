import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { Db } from '../../storage'
import { openDb } from '../../storage'
import { buildApp } from '../../server'
import { createBrand, createCampaign, createContent, createProduct } from '../studio/repository'
import { createScript } from '../writing/repository'
import { AGENT_TIMEOUT_MS, runAgent, runAgentProcess } from './runner'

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

describe('argumentos do agente (anexos)', () => {
  const BASE = [
    'run',
    '--agent',
    'content-writer',
    '--model',
    'opencode-go/glm-5.3-flash',
    '--format',
    'json'
  ]

  it('não inclui --file quando não há anexo', async () => {
    const { buildAgentArgs } = await import('./runner')
    const args = buildAgentArgs({ model: 'glm-5.3-flash', prompt: 'pedido' })

    expect(args).toEqual([...BASE, 'pedido'])
    expect(args).not.toContain('--file')
  })

  it('acrescenta --file por anexo e mantém o prompt como último argumento', async () => {
    const { buildAgentArgs } = await import('./runner')
    const args = buildAgentArgs({
      model: 'glm-5.3-flash',
      prompt: 'pedido',
      attachments: ['C:/dados/referencia.png']
    })

    expect(args.slice(0, BASE.length)).toEqual(BASE)
    expect(args.slice(BASE.length, -1)).toEqual(['--file', 'C:/dados/referencia.png'])
    expect(args.at(-1)).toBe('pedido')
  })

  it('limita a quantidade de anexos por execução', async () => {
    const { buildAgentArgs, MAX_AGENT_ATTACHMENTS } = await import('./runner')
    const args = buildAgentArgs({
      model: 'glm-5.3-flash',
      prompt: 'pedido',
      attachments: ['a', 'b', 'c', 'd', 'e']
    })

    expect(MAX_AGENT_ATTACHMENTS).toBe(4)
    expect(args.filter((arg) => arg === '--file')).toHaveLength(MAX_AGENT_ATTACHMENTS)
    expect(args).not.toContain('e')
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
    const result = await runAgent({ skill: 'scriptwriter', prompt: 'x'.repeat(9000), model: 'glm-5.3-flash' })
    expect(result.error).toMatch(/muito longo/)
  })

  it('mantém o orçamento do agente em 180s (agente + provider = 360s no cliente)', async () => {
    expect(AGENT_TIMEOUT_MS).toBe(180_000)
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

describe('agente assíncrono (spawn)', () => {
  let app: FastifyInstance
  let db: Db

  /** Processo de teste: escreve um pedaço parcial e só depois o evento JSON com `label`. */
  const slowChild = (ms: number, label: string) => {
    const event = JSON.stringify(JSON.stringify({ text: label }))
    return [
      '-e',
      `process.stdout.write('parcial:\\n'); setTimeout(() => console.log(${event}), ${ms})`
    ]
  }

  beforeAll(async () => {
    db = openDb(':memory:')
    app = buildApp({ db })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    db.close()
  })

  it('responde outra requisição com o agente ainda rodando', async () => {
    let settled = false
    const slow = runAgentProcess({
      bin: process.execPath,
      args: slowChild(1000, 'fim'),
      timeoutMs: 10_000
    }).then((result) => {
      settled = true
      return result
    })

    // Com `spawnSync` esta linha só rodaria depois do processo terminar.
    const health = await app.inject({ method: 'GET', url: '/health' })
    expect(health.statusCode).toBe(200)
    expect(settled).toBe(false)

    expect(await slow).toEqual({ output: 'fim', error: null })
  })

  it('mata o processo e devolve erro legível no timeout', async () => {
    const started = Date.now()
    const result = await runAgentProcess({
      bin: process.execPath,
      args: slowChild(30_000, 'nunca deve sair'),
      timeoutMs: 200
    })

    expect(result.output).toBe('')
    expect(result.error).toBe('timeout ao executar o agente após 0.2s')
    expect(Date.now() - started).toBeLessThan(5_000)
  })

  it(
    'fecha o stdin do filho e ainda captura o stdout',
    async () => {
      // Filho que só termina ao receber EOF no stdin (como o `opencode run`).
      // Com stdin em pipe, ele ficaria preso até o timeout.
      const started = Date.now()
      const result = await runAgentProcess({
        bin: process.execPath,
        args: ['-e', "process.stdout.write('stdout-vivo\\n'); process.stdin.resume()"],
        timeoutMs: 10_000
      })

      expect(result).toEqual({ output: 'stdout-vivo', error: null })
      expect(Date.now() - started).toBeLessThan(5_000)
    },
    15_000
  )

  it('não compartilha a saída entre chamadas concorrentes', async () => {
    const [lento, rapido] = await Promise.all([
      runAgentProcess({ bin: process.execPath, args: slowChild(300, 'lento'), timeoutMs: 10_000 }),
      runAgentProcess({ bin: process.execPath, args: slowChild(60, 'rápido'), timeoutMs: 10_000 })
    ])

    expect(lento).toEqual({ output: 'lento', error: null })
    expect(rapido).toEqual({ output: 'rápido', error: null })
  })

  it('mock responde na hora, sem abrir processo', async () => {
    const previous = process.env.ORCHESTRATOR
    process.env.ORCHESTRATOR = 'mock'
    try {
      const started = Date.now()
      const result = await runAgent({ skill: 'scriptwriter', prompt: 'oi', model: 'glm-5.3-flash' })
      expect(result).toEqual({ output: '[mock:scriptwriter:glm-5.3-flash] oi', error: null })
      expect(Date.now() - started).toBeLessThan(500)
    } finally {
      if (previous === undefined) delete process.env.ORCHESTRATOR
      else process.env.ORCHESTRATOR = previous
    }
  })
})

describe('timeout por chamada (api-client)', () => {
  /**
   * O fonte do `@saas/api-client` fica fora do `rootDir` do app-api (e não é dependência
   * declarada aqui), então o import é dinâmico com specifier em variável: o vitest resolve
   * em runtime e o `tsc` não expande o programa do app.
   */
  const API_CLIENT_PATH = '../../../../../packages/api-client/src/index'

  interface PerCallOptions {
    timeoutMs?: number
  }

  interface TestApiClient {
    request: <T>(path: string, init?: RequestInit, options?: PerCallOptions) => Promise<T>
    get: <T>(path: string, options?: PerCallOptions) => Promise<T>
    post: <T>(path: string, body?: unknown, options?: PerCallOptions) => Promise<T>
    put: <T>(path: string, body?: unknown, options?: PerCallOptions) => Promise<T>
    patch: <T>(path: string, body?: unknown, options?: PerCallOptions) => Promise<T>
    delete: <T>(path: string, options?: PerCallOptions) => Promise<T>
    upload: <T>(path: string, form: FormData, options?: PerCallOptions) => Promise<T>
  }

  async function createClient(options: { baseUrl: string; timeoutMs?: number }) {
    const module = (await import(API_CLIENT_PATH)) as {
      createApiClient: (options: { baseUrl: string; timeoutMs?: number }) => TestApiClient
    }
    return module.createApiClient(options)
  }

  const timeoutError = () => {
    const error = new Error('demorou demais')
    error.name = 'TimeoutError'
    return error
  }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('mantém 30s quando a chamada não pede timeout', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw timeoutError() }))
    const client = await createClient({ baseUrl: '' })
    await expect(client.get('/api/assets')).rejects.toThrow('tempo esgotado após 30s')
  })

  it('usa o timeout por chamada em todos os verbos', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw timeoutError() }))
    const client = await createClient({ baseUrl: '' })
    const options = { timeoutMs: 360_000 }
    const calls = [
      client.request('/x', {}, options),
      client.get('/x', options),
      client.post('/x', {}, options),
      client.put('/x', {}, options),
      client.patch('/x', {}, options),
      client.delete('/x', options),
      client.upload('/x', new FormData(), options)
    ]
    for (const call of calls) {
      await expect(call).rejects.toThrow('tempo esgotado após 360s')
    }
  })

  it('mantém o timeout do cliente quando a chamada não informa', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw timeoutError() }))
    const client = await createClient({ baseUrl: '', timeoutMs: 5_000 })
    await expect(client.post('/x', {})).rejects.toThrow('tempo esgotado após 5s')
  })

  it('respeita o signal do chamador', async () => {
    const signals: Array<AbortSignal | null | undefined> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        signals.push(init?.signal)
        throw timeoutError()
      })
    )
    const controller = new AbortController()
    const client = await createClient({ baseUrl: '' })

    await expect(
      client.request('/x', { signal: controller.signal }, { timeoutMs: 90_000 })
    ).rejects.toThrow('tempo esgotado após 90s')
    expect(signals).toEqual([controller.signal])
  })
})
