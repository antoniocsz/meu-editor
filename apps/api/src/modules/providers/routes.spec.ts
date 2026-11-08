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
  const previousOpenRouterKey = process.env.OPENROUTER_API_KEY
  const previousOpenRouterModel = process.env.OPENROUTER_IMAGE_MODEL
  const previousDataDir = process.env.DATA_DIR
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'providers-test-'))

  beforeAll(async () => {
    process.env.DATA_DIR = dataDir
    delete process.env.OPENAI_API_KEY
    delete process.env.OPENROUTER_API_KEY
    delete process.env.OPENROUTER_IMAGE_MODEL
    app = buildApp({ db: openDb(':memory:') })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    if (previousKey !== undefined) process.env.OPENAI_API_KEY = previousKey
    if (previousOpenRouterKey !== undefined) process.env.OPENROUTER_API_KEY = previousOpenRouterKey
    if (previousOpenRouterModel !== undefined) {
      process.env.OPENROUTER_IMAGE_MODEL = previousOpenRouterModel
    }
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

  it('openai fica indisponível sem chave e disponível quando a env existe', async () => {
    vi.stubEnv('OPENAI_API_KEY', '')
    try {
      const res = await app.inject({ method: 'GET', url: '/api/image-providers' })
      const openai = res.json().find((item: { id: string }) => item.id === 'openai')
      expect(openai.available).toBe(false)
      expect(openai.reason).toBe('defina OPENAI_API_KEY')
    } finally {
      vi.unstubAllEnvs()
    }

    vi.stubEnv('OPENAI_API_KEY', 'sk-test')
    try {
      const res = await app.inject({ method: 'GET', url: '/api/image-providers' })
      const openai = res.json().find((item: { id: string }) => item.id === 'openai')
      expect(openai.available).toBe(true)
      expect(openai.reason).toBeUndefined()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('usa gpt-image-1-mini por default e aceita OPENAI_IMAGE_MODEL', async () => {
    process.env.OPENAI_API_KEY = 'sk-test'
    const originalFetch = globalThis.fetch
    const models: Array<string | undefined> = []
    globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      models.push((JSON.parse(String(init?.body)) as { model?: string }).model)
      return new Response(JSON.stringify({ data: [{ b64_json: Buffer.from('png').toString('base64') }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    }) as typeof fetch

    try {
      await app.inject({
        method: 'POST',
        url: '/api/image-providers/generate',
        payload: { provider: 'openai', prompt: 'modelo default' }
      })
      process.env.OPENAI_IMAGE_MODEL = 'gpt-image-1'
      await app.inject({
        method: 'POST',
        url: '/api/image-providers/generate',
        payload: { provider: 'openai', prompt: 'modelo sobrescrito' }
      })
      expect(models).toEqual(['gpt-image-1-mini', 'gpt-image-1'])
    } finally {
      delete process.env.OPENAI_API_KEY
      delete process.env.OPENAI_IMAGE_MODEL
      globalThis.fetch = originalFetch
    }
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

  it('openrouter fica indisponível sem chave e disponível quando a env existe', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/image-providers' })
    const off = res.json().find((item: { id: string }) => item.id === 'openrouter')
    expect(off.available).toBe(false)
    expect(off.reason).toBe('defina OPENROUTER_API_KEY')
    expect(off.model).toBe('openai/gpt-image-2')

    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    try {
      const on = await app.inject({ method: 'GET', url: '/api/image-providers' })
      const openrouter = on.json().find((item: { id: string }) => item.id === 'openrouter')
      expect(openrouter.available).toBe(true)
      expect(openrouter.reason).toBeUndefined()
    } finally {
      vi.unstubAllEnvs()
    }

    vi.stubEnv('OPENROUTER_IMAGE_MODEL', 'google/gemini-3-pro-image')
    try {
      const custom = await app.inject({ method: 'GET', url: '/api/image-providers' })
      const openrouter = custom.json().find((item: { id: string }) => item.id === 'openrouter')
      expect(openrouter.model).toBe('google/gemini-3-pro-image')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('openrouter gera imagem com o mime devolvido pela API', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    const webp = Buffer.from('524946462405000057454250565038', 'hex')
    const requests: Array<{ url: string; authorization: string | undefined; body: unknown }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        requests.push({
          url,
          authorization: (init?.headers as Record<string, string>).authorization,
          body: JSON.parse(String(init?.body))
        })
        return new Response(
          JSON.stringify({
            data: [{ b64_json: webp.toString('base64'), media_type: 'image/webp' }],
            usage: { cost: 0.006 }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      })
    )

    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/image-providers/generate',
        payload: { provider: 'openrouter', prompt: 'capa webp', width: 1280, height: 720 }
      })
      expect(res.statusCode).toBe(201)
      const assetId = res.json().assetId
      expect(assetId).toBeTruthy()

      expect(requests).toEqual([
        {
          url: 'https://openrouter.ai/api/v1/images',
          authorization: 'Bearer or-test',
          body: { model: 'openai/gpt-image-2', prompt: 'capa webp', aspect_ratio: '16:9' }
        }
      ])

      const file = await app.inject({ method: 'GET', url: `/api/assets/${assetId}/file` })
      expect(file.statusCode).toBe(200)
      expect(file.headers['content-type']).toContain('image/webp')
      expect(file.rawPayload.equals(webp)).toBe(true)
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('openrouter deriva aspect_ratio da proporção pedida', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    const calls: Array<{ url: string; ratio: string }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as { aspect_ratio?: string }
        calls.push({ url, ratio: body.aspect_ratio ?? '' })
        return new Response(
          JSON.stringify({ data: [{ b64_json: Buffer.from('png').toString('base64') }] }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      })
    )

    try {
      const generate = (payload: Record<string, unknown>) =>
        app.inject({ method: 'POST', url: '/api/image-providers/generate', payload })
      await generate({ provider: 'openrouter', prompt: 'horizontal', width: 1280, height: 720 })
      await generate({ provider: 'openrouter', prompt: 'vertical', width: 1080, height: 1920 })
      await generate({ provider: 'openrouter', prompt: 'sem dimensões' })
      expect(calls.map((call) => call.ratio)).toEqual(['16:9', '9:16', '1:1'])
      expect(calls.every((call) => call.url === 'https://openrouter.ai/api/v1/images')).toBe(true)
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('openrouter devolve status error com a mensagem da API', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('{"error":{"message":"Invalid API key"}}', {
            status: 401,
            headers: { 'content-type': 'application/json' }
          })
      )
    )

    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/image-providers/generate',
        payload: { provider: 'openrouter', prompt: 'erro de chave' }
      })
      expect(res.statusCode).toBe(400)
      const body = res.json() as { status: string; message: string }
      expect(body.status).toBe('error')
      expect(body.message).toContain('OpenRouter respondeu 401')
      expect(body.message).toContain('Invalid API key')
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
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
