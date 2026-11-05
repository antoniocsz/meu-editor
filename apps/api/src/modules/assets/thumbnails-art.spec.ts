import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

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
  })

  it('404 para conteúdo inexistente', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/contents/nao-existe/thumbnails/art',
      payload: { provider: 'manual' }
    })
    expect(res.statusCode).toBe(404)
  })
})
