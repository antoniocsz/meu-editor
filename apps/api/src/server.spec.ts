import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp, isAllowedOrigin, isLocalHost } from './server'
import { openDb } from './storage'

const brand = { name: 'Marca Guard', colors: ['#fff'], tone: 'direto' }

describe('guard de host/origin', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = buildApp({ db: openDb(':memory:') })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  it('aceita host loopback e rejeita host externo', () => {
    expect(isLocalHost('localhost:3000')).toBe(true)
    expect(isLocalHost('127.0.0.1:3000')).toBe(true)
    expect(isLocalHost('[::1]:3000')).toBe(true)
    expect(isLocalHost('evil.example.com')).toBe(false)
    expect(isLocalHost('127.0.0.1.evil.com')).toBe(false)
    expect(isLocalHost(undefined)).toBe(false)
  })

  it('aceita origin ausente ou local e rejeita externo/null', () => {
    expect(isAllowedOrigin(undefined)).toBe(true)
    expect(isAllowedOrigin('http://localhost:3001')).toBe(true)
    expect(isAllowedOrigin('http://127.0.0.1:3001')).toBe(true)
    expect(isAllowedOrigin('https://evil.example.com')).toBe(false)
    expect(isAllowedOrigin('null')).toBe(false)
  })

  it('rejeita request com Host externo (DNS rebinding)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { host: 'evil.example.com' }
    })
    expect(res.statusCode).toBe(403)
  })

  it('rejeita mutação com Origin externo e não cria nada', async () => {
    const blocked = await app.inject({
      method: 'POST',
      url: '/api/brands',
      headers: { origin: 'https://evil.example.com' },
      payload: brand
    })
    expect(blocked.statusCode).toBe(403)

    const list = await app.inject({ method: 'GET', url: '/api/brands' })
    expect(list.json()).toHaveLength(0)
  })

  it('aceita mutação sem Origin (server-side)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/brands',
      payload: { ...brand, name: 'Sem Origin' }
    })
    expect(res.statusCode).toBe(201)
  })

  it('aceita mutação com Origin do web local', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/brands',
      headers: { origin: 'http://localhost:3001' },
      payload: { ...brand, name: 'Com Origin' }
    })
    expect(res.statusCode).toBe(201)
  })

  it('permite liberar origens extras via ALLOWED_ORIGINS', () => {
    process.env.ALLOWED_ORIGINS = 'https://studio.local'
    try {
      expect(isAllowedOrigin('https://studio.local')).toBe(true)
      expect(isAllowedOrigin('https://outro.local')).toBe(false)
    } finally {
      delete process.env.ALLOWED_ORIGINS
    }
  })
})

describe('error handler', () => {
  it('preserva status 4xx do Fastify em vez de virar 500', async () => {
    const app = buildApp({ db: openDb(':memory:') })
    await app.ready()
    const res = await app.inject({
      method: 'POST',
      url: '/api/brands',
      headers: { 'content-type': 'application/xml' },
      payload: 'nao-e-json'
    })
    expect(res.statusCode).toBe(415)
    expect(res.json().error).not.toBe('erro interno')
    await app.close()
  })
})
