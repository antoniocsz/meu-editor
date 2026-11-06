import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import type {
  AssetPatch,
  ThumbnailArtInput,
  ThumbnailInput,
  VideoClip,
  VideoProjectInput
} from '@saas/contracts'
import { buildApp } from './server'
import { openDb, type Db } from './storage'

describe('contratos de payload (schema <-> tipo)', () => {
  let app: FastifyInstance
  let db: Db
  let contentId: string
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contracts-test-'))
  const previousDataDir = process.env.DATA_DIR
  const previousOrchestrator = process.env.ORCHESTRATOR

  beforeAll(async () => {
    process.env.DATA_DIR = dataDir
    process.env.ORCHESTRATOR = 'mock'
    db = openDb(':memory:')
    app = buildApp({ db })
    await app.ready()

    const at = new Date().toISOString()
    db.prepare(
      `INSERT INTO assets (id, content_id, name, kind, mime, size, width, height, duration_seconds, tags_json, file_name, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run('a1', null, 'Vídeo 1', 'video', 'video/mp4', 10, 1080, 1920, 10, '[]', 'a1.mp4', at, at)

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
    if (previousDataDir === undefined) delete process.env.DATA_DIR
    else process.env.DATA_DIR = previousDataDir
    if (previousOrchestrator === undefined) delete process.env.ORCHESTRATOR
    else process.env.ORCHESTRATOR = previousOrchestrator
    fs.rmSync(dataDir, { recursive: true, force: true })
  })

  it('aceita clipe sem volume — o tipo é opcional e o schema aplica o default 1', async () => {
    // Se o schema exigisse `volume`, este payload (válido para o tipo) tomaria 400.
    const clip: VideoClip = { id: 'c1', assetId: 'a1', name: 'Cena', trimStart: 0, trimEnd: 2 }
    const payload: VideoProjectInput = { clips: [clip], captions: [], overlays: [] }

    const res = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload
    })

    expect(res.statusCode).toBe(200)
    expect(res.json().clips[0].volume).toBe(1)
  })

  it('aceita patch de asset descrito por AssetPatch', async () => {
    const patch: AssetPatch = { tags: ['capa'] }
    const res = await app.inject({ method: 'PATCH', url: '/api/assets/a1', payload: patch })

    expect(res.statusCode).toBe(200)
    expect(res.json().tags).toEqual(['capa'])
  })

  it('mantém minProperties no patch de asset', async () => {
    const res = await app.inject({ method: 'PATCH', url: '/api/assets/a1', payload: {} })
    expect(res.statusCode).toBe(400)
  })

  it('aceita thumbnail sem dimensões — o repositório aplica o canvas padrão', async () => {
    const input: ThumbnailInput = { name: 'Capa', config: { title: 'Olá' } }
    const res = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/thumbnails`,
      payload: input
    })

    expect(res.statusCode).toBe(201)
    expect(res.json().width).toBe(1280)
    expect(res.json().height).toBe(720)

    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/thumbnails/${res.json().id}`,
      payload: {}
    })
    expect(patch.statusCode).toBe(400)
  })

  it('aceita arte de thumbnail com o provider exigido pelo tipo', async () => {
    const input: ThumbnailArtInput = { provider: 'manual' }
    const res = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/thumbnails/art`,
      payload: input
    })

    expect(res.statusCode).toBe(201)
    expect(res.json().status).toBe('done')
  })
})
