import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

describe('video api', () => {
  let app: FastifyInstance
  let contentId: string

  beforeAll(async () => {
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
  })

  it('retorna projeto vazio por padrão', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/contents/${contentId}/video` })
    expect(res.statusCode).toBe(200)
    expect(res.json().clips).toEqual([])
    expect(res.json().width).toBe(1080)
  })

  it('salva e recupera timeline', async () => {
    const payload = {
      clips: [
        { id: 'c1', assetId: 'a1', name: 'Cena 1', trimStart: 0, trimEnd: 5, volume: 1 },
        { id: 'c2', assetId: 'a2', name: 'Cena 2', trimStart: 2, trimEnd: 8, volume: 0.8 }
      ],
      captions: [{ id: 'cap1', text: 'Olá', start: 0, end: 2 }],
      overlays: [{ id: 'o1', text: 'CTA', start: 4, end: 6, position: 'bottom' }],
      audioAssetId: null,
      audioVolume: 1
    }
    const res = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().clips).toHaveLength(2)

    const get = await app.inject({ method: 'GET', url: `/api/contents/${contentId}/video` })
    expect(get.json().captions[0].text).toBe('Olá')
  })

  it('404 para conteúdo inexistente', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/contents/nao-existe/video' })
    expect(res.statusCode).toBe(404)
  })
})
