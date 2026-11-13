import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'
import { buildArtDirectorRequest, buildPromptRequest, extractVisualPrompt } from './thumbnails-art'

const BRIEFING = 'fundo escuro com nevoa e luz lateral'

describe('pedido ao agente de arte', () => {
  it('põe o briefing entre aspas como lista de restrições', () => {
    const prompt = buildArtDirectorRequest({
      title: 'Vídeo de teste',
      format: 'video',
      idea: BRIEFING
    })

    expect(prompt).toContain(
      `Briefing do usuário (obrigatório, use exatamente estes elementos): "${BRIEFING}".`
    )
    expect(prompt).toContain('Não acrescente elementos que não estejam no briefing')
    expect(prompt).toContain('mantenha genérico em vez de inventar')
    expect(prompt).toContain('no text, no letters, no watermark, no logos')
    expect(prompt).toContain('Responda no formato CONCEITO / PROMPT / TEXTO NA IMAGEM')
  })

  it('mantém título e formato como contexto secundário, não como fonte de elementos', () => {
    const prompt = buildArtDirectorRequest({
      title: 'Vídeo de teste',
      format: 'video',
      idea: BRIEFING
    })

    const [primary = '', secondary = ''] = prompt.split('Contexto secundário')
    expect(primary).not.toContain('Vídeo de teste')
    expect(secondary).toContain('não use como fonte de elementos visuais')
    expect(secondary).toContain('"Vídeo de teste"')
    expect(secondary).toContain('formato video')
  })

  it('usa o título como briefing mínimo quando não há ideia', () => {
    const prompt = buildArtDirectorRequest({ title: 'Vídeo de teste', format: 'video' })

    expect(prompt).toContain(
      'Briefing do usuário (obrigatório, use exatamente estes elementos do título): "Vídeo de teste".'
    )
    expect(prompt).toContain('Sem briefing visual: componha o restante livremente')
    expect(prompt).toContain('sem acrescentar assunto que o título não peça')
    expect(prompt).not.toContain('arte de fundo para thumbnail, sem texto')
  })
})

describe('pedido do endpoint de prompt (do zero vs refine)', () => {
  const PREVIOUS = 'dark background with fog, side light, no text, no letters, no watermark, no logos'

  it('gera do zero quando não há prompt anterior', () => {
    const request = buildPromptRequest({ title: 'Vídeo de teste', format: 'video', idea: BRIEFING })

    expect(request).toBe(
      buildArtDirectorRequest({ title: 'Vídeo de teste', format: 'video', idea: BRIEFING })
    )
  })

  it('refine usa o prompt anterior como base e o feedback como única mudança pedida', () => {
    const request = buildPromptRequest({
      title: 'Vídeo de teste',
      format: 'video',
      prompt: PREVIOUS,
      feedback: 'menos névoa e personagem à direita'
    })

    expect(request).toContain(
      `Prompt visual anterior (esta é a base; preserve os elementos que o feedback não pede para mudar): "${PREVIOUS}"`
    )
    expect(request).toContain(
      'Feedback do usuário (aplique exatamente este pedido): "menos névoa e personagem à direita"'
    )
    expect(request).toContain('aplicando somente o que o feedback pede')
    expect(request).toContain('não acrescente elementos novos')
    expect(request).toContain('no text, no letters, no watermark, no logos')
    expect(request).toContain('Responda no formato CONCEITO / PROMPT / TEXTO NA IMAGEM')
    // O modo refine parte do prompt anterior, não do briefing.
    expect(request).not.toContain('Briefing do usuário')
  })
})

describe('extractVisualPrompt', () => {
  it('pega só o bloco PROMPT quando o agente responde nas três seções', () => {
    const output = [
      'CONCEITO:',
      'fundo escuro com névoa',
      '',
      'PROMPT:',
      'dark background with fog, no text, no letters, no watermark, no logos',
      '',
      'TEXTO NA IMAGEM:',
      'nenhum'
    ].join('\n')

    expect(extractVisualPrompt(output)).toBe(
      'dark background with fog, no text, no letters, no watermark, no logos'
    )
  })

  it('usa a saída inteira quando não há bloco PROMPT', () => {
    expect(extractVisualPrompt('  dark background with fog  ')).toBe('dark background with fog')
  })

  it('limita o prompt final a 4000 caracteres', () => {
    expect(extractVisualPrompt(`PROMPT: ${'a'.repeat(5000)}`)).toHaveLength(4000)
  })
})

describe('thumbnail art (agente + provider)', () => {
  let app: FastifyInstance
  let contentId: string
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thumb-art-test-'))
  const previousDataDir = process.env.DATA_DIR
  const previousOrchestrator = process.env.ORCHESTRATOR

  beforeAll(async () => {
    process.env.DATA_DIR = dataDir
    process.env.ORCHESTRATOR = 'mock'
    app = buildApp({ db: openDb(':memory:') })
    await app.ready()

    const brand = await app.inject({ method: 'POST', url: '/api/brands', payload: { name: 'B' } })
    const product = await app.inject({
      method: 'POST',
      url: '/api/products',
      payload: { brandId: brand.json().id, name: 'P' }
    })
    const campaign = await app.inject({
      method: 'POST',
      url: '/api/campaigns',
      payload: { productId: product.json().id, name: 'C' }
    })
    const content = await app.inject({
      method: 'POST',
      url: '/api/contents',
      payload: { campaignId: campaign.json().id, title: 'Vídeo de teste', format: 'video' }
    })
    contentId = content.json().id
  })

  afterAll(async () => {
    await app.close()
    if (previousDataDir === undefined) delete process.env.DATA_DIR
    else process.env.DATA_DIR = previousDataDir
    if (previousOrchestrator === undefined) delete process.env.ORCHESTRATOR
    else process.env.ORCHESTRATOR = previousOrchestrator
    fs.rmSync(dataDir, { recursive: true, force: true })
  })

  it('gera prompt com o agente e imagem com o provider manual', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/thumbnails/art`,
      payload: { provider: 'manual', idea: 'fundo escuro com foco à direita', width: 1280, height: 720 }
    })

    expect(res.statusCode).toBe(201)
    const body = res.json()
    expect(body.status).toBe('done')
    expect(body.assetId).toBeTruthy()
    expect(body.runId).toBeTruthy()
    expect(body.prompt).toContain('art-director')

    const file = await app.inject({ method: 'GET', url: `/api/assets/${body.assetId}/file` })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toContain('image/svg+xml')

    const runs = await app.inject({ method: 'GET', url: `/api/agent-runs?contentId=${contentId}` })
    expect(runs.json()).toHaveLength(1)
    expect(runs.json()[0].skill).toBe('art-director')
    // O pedido enviado ao runner leva o briefing literal e a regra anti-invenção.
    expect(runs.json()[0].prompt).toContain('"fundo escuro com foco à direita"')
    expect(runs.json()[0].prompt).toContain('Não acrescente elementos que não estejam no briefing')
  })

  it('404 para conteúdo inexistente', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/contents/nao-existe/thumbnails/art',
      payload: { provider: 'manual' }
    })
    expect(res.statusCode).toBe(404)
  })

  it('usa o prompt explícito no provider sem rodar o agente', async () => {
    const runsBefore = await app.inject({
      method: 'GET',
      url: `/api/agent-runs?contentId=${contentId}`
    })
    const explicit = 'dark background with fog, no text, no letters, no watermark, no logos'

    const res = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/thumbnails/art`,
      payload: { provider: 'manual', prompt: explicit, width: 1280, height: 720 }
    })

    expect(res.statusCode).toBe(201)
    const body = res.json()
    expect(body.status).toBe('done')
    expect(body.prompt).toBe(explicit)
    // Sem agente não há run; o prompt foi direto para o provider.
    expect(body.runId).toBeUndefined()
    expect(body.assetId).toBeTruthy()

    const runsAfter = await app.inject({
      method: 'GET',
      url: `/api/agent-runs?contentId=${contentId}`
    })
    expect(runsAfter.json()).toHaveLength(runsBefore.json().length)

    const file = await app.inject({ method: 'GET', url: `/api/assets/${body.assetId}/file` })
    expect(file.body).toContain('dark background with fog')
  })
})
