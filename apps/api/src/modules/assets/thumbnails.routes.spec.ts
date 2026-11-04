import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

describe('thumbnails api', () => {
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
})
