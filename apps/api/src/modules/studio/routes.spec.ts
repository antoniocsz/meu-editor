import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

describe('studio api', () => {
  let app: FastifyInstance
  let brandId: string
  let productId: string
  let campaignId: string
  let contentId: string
  let looseContentId: string

  beforeAll(async () => {
    app = buildApp({ db: openDb(':memory:') })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  it('cria marca', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/brands',
      payload: { name: 'Marca', colors: ['#fff'], tone: 'direto' }
    })
    expect(res.statusCode).toBe(201)
    const body = res.json()
    expect(body.name).toBe('Marca')
    brandId = body.id
  })

  it('cria produto e campanha e conteúdo', async () => {
    const product = await app.inject({
      method: 'POST',
      url: '/api/products',
      payload: { brandId, name: 'Produto' }
    })
    expect(product.statusCode).toBe(201)
    productId = product.json().id

    const campaign = await app.inject({
      method: 'POST',
      url: '/api/campaigns',
      payload: { productId, name: 'Campanha', channels: ['tiktok'] }
    })
    expect(campaign.statusCode).toBe(201)
    campaignId = campaign.json().id

    const content = await app.inject({
      method: 'POST',
      url: '/api/contents',
      payload: { campaignId, title: 'Vídeo 1', format: 'video' }
    })
    expect(content.statusCode).toBe(201)
    contentId = content.json().id
    expect(content.json().status).toBe('draft')
  })

  it('cria conteúdo sem campanha', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/contents',
      payload: { title: 'Edição solta', format: 'post' }
    })
    expect(res.statusCode).toBe(201)
    const body = res.json()
    expect(body.campaignId).toBeNull()
    expect(body.status).toBe('draft')
    looseContentId = body.id
  })

  it('lista e filtra por pai', async () => {
    const products = await app.inject({ method: 'GET', url: `/api/products?brandId=${brandId}` })
    expect(products.json()).toHaveLength(1)

    const campaigns = await app.inject({ method: 'GET', url: `/api/campaigns?productId=${productId}` })
    expect(campaigns.json()).toHaveLength(1)

    const contents = await app.inject({ method: 'GET', url: `/api/contents?campaignId=${campaignId}` })
    expect(contents.json()).toHaveLength(1)

    const allContents = await app.inject({ method: 'GET', url: '/api/contents' })
    expect(allContents.json()).toHaveLength(2)
  })

  it('atualiza conteúdo', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/contents/${contentId}`,
      payload: { status: 'ready' }
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().status).toBe('ready')
  })

  it('valida payload e 404', async () => {
    const invalid = await app.inject({ method: 'POST', url: '/api/brands', payload: {} })
    expect(invalid.statusCode).toBe(400)

    const missing = await app.inject({ method: 'GET', url: '/api/brands/nao-existe' })
    expect(missing.statusCode).toBe(404)
  })

  it('remove marca sem apagar produto e edições', async () => {
    const del = await app.inject({ method: 'DELETE', url: `/api/brands/${brandId}` })
    expect(del.statusCode).toBe(204)

    const product = await app.inject({ method: 'GET', url: `/api/products/${productId}` })
    expect(product.statusCode).toBe(200)
    expect(product.json().brandId).toBeNull()

    const contents = await app.inject({ method: 'GET', url: '/api/contents' })
    expect(contents.json()).toHaveLength(2)
  })

  it('remove produto sem apagar campanha', async () => {
    const del = await app.inject({ method: 'DELETE', url: `/api/products/${productId}` })
    expect(del.statusCode).toBe(204)

    const campaign = await app.inject({ method: 'GET', url: `/api/campaigns/${campaignId}` })
    expect(campaign.statusCode).toBe(200)
    expect(campaign.json().productId).toBeNull()
  })

  it('remove campanha mantendo a edição desvinculada', async () => {
    const del = await app.inject({ method: 'DELETE', url: `/api/campaigns/${campaignId}` })
    expect(del.statusCode).toBe(204)

    const content = await app.inject({ method: 'GET', url: `/api/contents/${contentId}` })
    expect(content.statusCode).toBe(200)
    expect(content.json().campaignId).toBeNull()

    const loose = await app.inject({ method: 'GET', url: `/api/contents/${looseContentId}` })
    expect(loose.json().campaignId).toBeNull()

    const contents = await app.inject({ method: 'GET', url: '/api/contents' })
    expect(contents.json()).toHaveLength(2)
  })
})
