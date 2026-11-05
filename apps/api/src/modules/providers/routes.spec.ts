import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb } from '../../storage'

describe('image providers api', () => {
  let app: FastifyInstance
  const previousKey = process.env.OPENAI_API_KEY
  const previousDataDir = process.env.DATA_DIR
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'providers-test-'))

  beforeAll(async () => {
    process.env.DATA_DIR = dataDir
    delete process.env.OPENAI_API_KEY
    app = buildApp({ db: openDb(':memory:') })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    if (previousKey !== undefined) process.env.OPENAI_API_KEY = previousKey
    if (previousDataDir === undefined) delete process.env.DATA_DIR
    else process.env.DATA_DIR = previousDataDir
    fs.rmSync(dataDir, { recursive: true, force: true })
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

  it('openai gera PNG quando a API responde', async () => {
    process.env.OPENAI_API_KEY = 'sk-test'
    const originalFetch = globalThis.fetch
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ data: [{ b64_json: png.toString('base64') }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    }) as typeof fetch

    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/image-providers/generate',
        payload: { provider: 'openai', prompt: 'capa do vídeo', width: 1280, height: 720 }
      })
      expect(res.statusCode).toBe(201)
      const assetId = res.json().assetId
      expect(assetId).toBeTruthy()

      const file = await app.inject({ method: 'GET', url: `/api/assets/${assetId}/file` })
      expect(file.statusCode).toBe(200)
      expect(file.headers['content-type']).toContain('image/png')
      expect(file.rawPayload.equals(png)).toBe(true)
    } finally {
      globalThis.fetch = originalFetch
      delete process.env.OPENAI_API_KEY
    }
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
