import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { THUMBNAIL_PROMPT_MAX_CHARS } from '@saas/contracts'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

describe('thumbnails api', () => {
  let app: FastifyInstance
  let contentId: string
  const previousOrchestrator = process.env.ORCHESTRATOR

  beforeAll(async () => {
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
      payload: { campaignId: campaign.json().id, title: 'Vídeo', format: 'video' }
    })
    contentId = content.json().id
  })

  afterAll(async () => {
    await app.close()
    if (previousOrchestrator === undefined) delete process.env.ORCHESTRATOR
    else process.env.ORCHESTRATOR = previousOrchestrator
  })

  it('cria, lista e atualiza thumbnail', async () => {
    const created = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/thumbnails`,
      payload: {
        name: 'Capa A',
        config: { title: 'Título', backgroundColor: '#111111', titleSize: 90 }
      }
    })
    expect(created.statusCode).toBe(201)
    expect(created.json().width).toBe(1280)
    expect(created.json().config.title).toBe('Título')

    const list = await app.inject({ method: 'GET', url: `/api/contents/${contentId}/thumbnails` })
    expect(list.json()).toHaveLength(1)

    const updated = await app.inject({
      method: 'PATCH',
      url: `/api/thumbnails/${created.json().id}`,
      payload: { config: { title: 'Novo' } }
    })
    expect(updated.json().config.title).toBe('Novo')
  })

  it('remove thumbnail', async () => {
    const created = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/thumbnails`,
      payload: { name: 'Capa B' }
    })
    const del = await app.inject({ method: 'DELETE', url: `/api/thumbnails/${created.json().id}` })
    expect(del.statusCode).toBe(204)
  })

  describe('prompt iterável', () => {
    it('gera prompt do zero e grava o run sem criar asset', async () => {
      const assetsBefore = await app.inject({
        method: 'GET',
        url: `/api/assets?contentId=${contentId}`
      })

      const res = await app.inject({
        method: 'POST',
        url: `/api/contents/${contentId}/thumbnails/art/prompt`,
        payload: { idea: 'fundo escuro com névoa' }
      })

      expect(res.statusCode).toBe(200)
      const body = res.json() as { prompt: string; runId: string }
      expect(body.prompt).toContain('art-director')
      expect(body.prompt).toContain('fundo escuro com névoa')
      expect(body.runId).toBeTruthy()

      const runs = await app.inject({
        method: 'GET',
        url: `/api/agent-runs?contentId=${contentId}`
      })
      const run = (runs.json() as Array<{ id: string; skill: string }>).find(
        (item) => item.id === body.runId
      )
      expect(run?.skill).toBe('art-director')

      // AC-1: só o agente roda — nenhum asset novo.
      const assetsAfter = await app.inject({
        method: 'GET',
        url: `/api/assets?contentId=${contentId}`
      })
      expect(assetsAfter.json()).toHaveLength(assetsBefore.json().length)
    })

    it('refina a partir do prompt anterior + feedback e devolve o revisado', async () => {
      const previous = 'dark background with heavy fog, no text, no letters, no watermark, no logos'

      const res = await app.inject({
        method: 'POST',
        url: `/api/contents/${contentId}/thumbnails/art/prompt`,
        payload: { prompt: previous, feedback: 'menos névoa e personagem à direita' }
      })

      expect(res.statusCode).toBe(200)
      const body = res.json() as { prompt: string; runId: string }
      // O mock ecoa o pedido: prova que o anterior e o feedback foram juntos ao agente.
      expect(body.prompt).toContain(previous)
      expect(body.prompt).toContain('menos névoa e personagem à direita')
      expect(body.runId).toBeTruthy()
    })

    it('exige feedback quando o prompt anterior é enviado', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `/api/contents/${contentId}/thumbnails/art/prompt`,
        payload: { prompt: 'dark background with fog' }
      })

      expect(res.statusCode).toBe(400)
      expect(res.json().error).toBe('informe feedback para refinar')
    })

    it('rejeita prompt acima do teto do contrato', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `/api/contents/${contentId}/thumbnails/art/prompt`,
        payload: {
          prompt: 'a'.repeat(THUMBNAIL_PROMPT_MAX_CHARS + 1),
          feedback: 'mais escuro'
        }
      })

      expect(res.statusCode).toBe(400)
    })

    it('404 para conteúdo inexistente', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/contents/nao-existe/thumbnails/art/prompt',
        payload: { idea: 'fundo escuro' }
      })

      expect(res.statusCode).toBe(404)
    })

    it('responde 502 legível quando o agente falha', async () => {
      vi.stubEnv('ORCHESTRATOR', 'real')
      vi.stubEnv('OPENCODE_BIN', 'binario-inexistente-alterai')
      try {
        const res = await app.inject({
          method: 'POST',
          url: `/api/contents/${contentId}/thumbnails/art/prompt`,
          payload: { idea: 'fundo escuro' }
        })

        expect(res.statusCode).toBe(502)
        expect(res.json().error).toBeTruthy()
      } finally {
        vi.unstubAllEnvs()
      }
    })
  })
})
