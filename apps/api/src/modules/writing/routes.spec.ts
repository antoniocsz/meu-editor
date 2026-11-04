import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

describe('writing api', () => {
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

  it('cria versões de roteiro e atualiza status', async () => {
    const v1 = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/scripts`,
      payload: { hook: 'Gancho', body: 'Corpo', cta: 'CTA' }
    })
    expect(v1.statusCode).toBe(201)
    expect(v1.json().version).toBe(1)

    const v2 = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/scripts`,
      payload: { hook: 'Gancho 2' }
    })
    expect(v2.json().version).toBe(2)

    const updated = await app.inject({
      method: 'PATCH',
      url: `/api/scripts/${v1.json().id}`,
      payload: { status: 'approved' }
    })
    expect(updated.json().status).toBe('approved')

    const list = await app.inject({ method: 'GET', url: `/api/contents/${contentId}/scripts` })
    expect(list.json()).toHaveLength(2)
    expect(list.json()[0].version).toBe(2)
  })

  it('cria, reordena e remove cenas', async () => {
    const a = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/scenes`,
      payload: { title: 'Cena 1', durationSeconds: 5 }
    })
    const b = await app.inject({
      method: 'POST',
      url: `/api/contents/${contentId}/scenes`,
      payload: { title: 'Cena 2', durationSeconds: 8 }
    })
    expect(a.statusCode).toBe(201)

    const order = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/scenes/order`,
      payload: { ids: [b.json().id, a.json().id] }
    })
    expect(order.json().map((s: { title: string }) => s.title)).toEqual(['Cena 2', 'Cena 1'])

    const del = await app.inject({ method: 'DELETE', url: `/api/scenes/${b.json().id}` })
    expect(del.statusCode).toBe(204)
    const list = await app.inject({ method: 'GET', url: `/api/contents/${contentId}/scenes` })
    expect(list.json()).toHaveLength(1)
    expect(list.json()[0].title).toBe('Cena 1')
  })

  it('404 para conteúdo/roteiro inexistente', async () => {
    const script = await app.inject({
      method: 'POST',
      url: '/api/contents/nao-existe/scripts',
      payload: {}
    })
    expect(script.statusCode).toBe(404)

    const missing = await app.inject({ method: 'GET', url: '/api/scripts/nao-existe' })
    expect(missing.statusCode).toBe(404)
  })
})
