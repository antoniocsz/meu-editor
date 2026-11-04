import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

const tmpdir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'render-test-'))

describe('render api (mock)', () => {
  let app: FastifyInstance
  let contentId: string
  let dataDir: string
  const previous = process.env.DATA_DIR
  const previousMode = process.env.RENDER_MODE

  beforeAll(async () => {
    dataDir = tmpdir()
    process.env.DATA_DIR = dataDir
    process.env.RENDER_MODE = 'mock'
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
    if (previous === undefined) delete process.env.DATA_DIR
    else process.env.DATA_DIR = previous
    if (previousMode === undefined) delete process.env.RENDER_MODE
    else process.env.RENDER_MODE = previousMode
    fs.rmSync(dataDir, { recursive: true, force: true })
  })

  it('renderiza (mock), baixa arquivo e pacote', async () => {
    await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload: {
        clips: [{ id: 'c1', assetId: 'a1', name: 'Cena', trimStart: 0, trimEnd: 2, volume: 1 }],
        captions: [],
        overlays: []
      }
    })

    const render = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/render`,
      payload: { format: '9:16' }
    })
    expect([200, 202]).toContain(render.statusCode)
    expect(render.json().status).toBe('done')
    const jobId = render.json().id

    const file = await app.inject({ method: 'GET', url: `/api/render-jobs/${jobId}/file` })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toContain('video/mp4')
    expect(file.rawPayload.toString()).toBe('mock-video')

    const pkg = await app.inject({ method: 'GET', url: `/api/render-jobs/${jobId}/package` })
    expect(pkg.statusCode).toBe(200)
    expect(pkg.json().format).toBe('9:16')
    expect(pkg.json().platforms).toContain('tiktok')

    const list = await app.inject({ method: 'GET', url: `/api/render-jobs?contentId=${contentId}` })
    expect(list.json()).toHaveLength(1)
  })
})
