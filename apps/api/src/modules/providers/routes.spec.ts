import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

describe('image providers api', () => {
  let app: FastifyInstance
  const previousKey = process.env.OPENAI_API_KEY

  beforeAll(async () => {
    delete process.env.OPENAI_API_KEY
    app = buildApp({ db: openDb(':memory:') })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    if (previousKey !== undefined) process.env.OPENAI_API_KEY = previousKey
  })

  it('lista providers e disponibilidade', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/image-providers' })
    expect(res.statusCode).toBe(200)
    const manual = res.json().find((item: { id: string }) => item.id === 'manual')
    expect(manual.available).toBe(true)
    const openai = res.json().find((item: { id: string }) => item.id === 'openai')
    expect(openai.available).toBe(false)
  })

  it('manual gera SVG como asset', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/image-providers/generate',
      payload: { provider: 'manual', prompt: 'conceito de capa', width: 640, height: 360 }
    })
    expect(res.statusCode).toBe(201)
    const assetId = res.json().assetId
    expect(assetId).toBeTruthy()

    const file = await app.inject({ method: 'GET', url: `/api/assets/${assetId}/file` })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toContain('image/svg+xml')
    expect(file.rawPayload.toString()).toContain('conceito de capa')
  })

  it('provider não configurado retorna 501', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/image-providers/generate',
      payload: { provider: 'openai', prompt: 'teste' }
    })
    expect(res.statusCode).toBe(501)
    expect(res.json().status).toBe('unsupported')
  })
})
