import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { IMAGE_REFERENCE_MAX_BYTES } from '@saas/contracts'
import { buildApp } from '../../server'
import { openDb, saveAssetBuffer, type Db } from '../../storage'
import { createAsset } from '../assets/repository'
import { generateImage } from './image-providers'

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)

const openRouterImageBody = (bodies: Array<Record<string, unknown>>) =>
  vi.fn(async (_url: string, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
    return new Response(JSON.stringify({ data: [{ b64_json: Buffer.from('png').toString('base64') }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    })
  })

describe('image providers api', () => {
  let app: FastifyInstance
  let db: Db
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
    db = openDb(':memory:')
    app = buildApp({ db })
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

      expect(res.json().costUsd).toBe(0.006)
      const asset = await app.inject({ method: 'GET', url: `/api/assets/${assetId}` })
      expect(asset.json().costUsd).toBe(0.006)
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('openrouter não inventa custo quando a API não devolve usage.cost', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    const usages: Array<Record<string, unknown>> = [{}, { cost: -1 }]
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const usage = usages.shift()
        return new Response(
          JSON.stringify({
            data: [{ b64_json: Buffer.from('png').toString('base64') }],
            usage
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      })
    )

    try {
      for (const prompt of ['sem usage', 'custo negativo']) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/image-providers/generate',
          payload: { provider: 'openrouter', prompt }
        })
        expect(res.statusCode).toBe(201)
        expect(res.json().costUsd).toBeUndefined()

        const asset = await app.inject({ method: 'GET', url: `/api/assets/${res.json().assetId}` })
        expect(asset.json().costUsd).toBeNull()
      }
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('arte de thumbnail usa nome legível e devolve o custo', async () => {
    vi.stubEnv('ORCHESTRATOR', 'mock')
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [{ b64_json: Buffer.from('png').toString('base64') }],
              usage: { cost: 0.013 }
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
      )
    )

    try {
      const brand = await app.inject({ method: 'POST', url: '/api/brands', payload: { name: 'M' } })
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
        payload: { campaignId: campaign.json().id, title: 'Vídeo de lançamento', format: 'video' }
      })

      const res = await app.inject({
        method: 'POST',
        url: `/api/contents/${content.json().id}/thumbnails/art`,
        payload: { provider: 'openrouter', width: 1280, height: 720 }
      })
      expect(res.statusCode).toBe(201)
      const body = res.json() as { status: string; assetId: string; costUsd?: number }
      expect(body.status).toBe('done')
      expect(body.costUsd).toBe(0.013)

      const asset = await app.inject({ method: 'GET', url: `/api/assets/${body.assetId}` })
      expect(asset.json().name).toBe('Arte — Vídeo de lançamento')
      expect(asset.json().costUsd).toBe(0.013)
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

  /** Asset de imagem real no storage: o provider lê o arquivo, nunca um caminho do cliente. */
  function referenceAsset(body: Buffer = PNG_1X1, mime = 'image/png') {
    const saved = saveAssetBuffer(body, 'referencia.png')
    return createAsset(db, {
      contentId: null,
      name: 'Referência',
      kind: 'image',
      mime,
      size: saved.size,
      fileName: saved.fileName
    })
  }

  it('openrouter envia input_references com data URL da referência', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    const asset = referenceAsset()
    const bodies: Array<Record<string, unknown>> = []
    vi.stubGlobal('fetch', openRouterImageBody(bodies))

    try {
      const result = await generateImage(db, {
        provider: 'openrouter',
        prompt: 'preserve o produto da referência',
        referenceAssetIds: [asset.id],
        width: 1280,
        height: 720
      })

      expect(result.status).toBe('done')
      expect(bodies).toEqual([
        {
          model: 'openai/gpt-image-2',
          prompt: 'preserve o produto da referência',
          aspect_ratio: '16:9',
          input_references: [
            {
              type: 'image_url',
              image_url: { url: `data:image/png;base64,${PNG_1X1.toString('base64')}` }
            }
          ]
        }
      ])
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('sem referência o body da openrouter continua model/prompt/aspect_ratio', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    const bodies: Array<Record<string, unknown>> = []
    vi.stubGlobal('fetch', openRouterImageBody(bodies))

    try {
      await generateImage(db, {
        provider: 'openrouter',
        prompt: 'sem referência',
        width: 1280,
        height: 720
      })

      expect(bodies).toHaveLength(1)
      expect(Object.keys(bodies[0] ?? {})).toEqual(['model', 'prompt', 'aspect_ratio'])
      expect(bodies[0]).not.toHaveProperty('input_references')
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('referência inválida devolve erro legível sem chamar a API', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const documento = createAsset(db, {
      contentId: null,
      name: 'briefing.pdf',
      kind: 'document',
      mime: 'application/pdf',
      size: 10,
      fileName: 'briefing.pdf'
    })
    const grande = createAsset(db, {
      contentId: null,
      name: 'grande.png',
      kind: 'image',
      mime: 'image/png',
      size: IMAGE_REFERENCE_MAX_BYTES + 1,
      fileName: 'grande.png'
    })
    const sumiu = createAsset(db, {
      contentId: null,
      name: 'sumiu.png',
      kind: 'image',
      mime: 'image/png',
      size: 10,
      fileName: 'sumiu.png'
    })

    try {
      const cases = [
        { assetId: documento.id, message: 'precisa ser uma imagem' },
        { assetId: grande.id, message: 'acima de 5 MB' },
        { assetId: sumiu.id, message: 'não encontrado' }
      ]

      for (const item of cases) {
        const result = await generateImage(db, {
          provider: 'openrouter',
          prompt: 'qualquer',
          referenceAssetIds: [item.assetId]
        })
        expect(result.status).toBe('error')
        expect(result.message).toContain(item.message)
      }

      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('openai ignora a referência e mantém o body atual', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test')
    const asset = referenceAsset()
    const bodies: Array<Record<string, unknown>> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
        return new Response(
          JSON.stringify({ data: [{ b64_json: Buffer.from('png').toString('base64') }] }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      })
    )

    try {
      const result = await generateImage(db, {
        provider: 'openai',
        prompt: 'capa',
        referenceAssetIds: [asset.id],
        width: 1280,
        height: 720
      })

      expect(result.status).toBe('done')
      expect(Object.keys(bodies[0] ?? {})).toEqual(['model', 'prompt', 'size', 'n'])
      expect(bodies[0]).not.toHaveProperty('input_references')
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })

  it('arte de thumbnail leva a referência ao provider', async () => {
    vi.stubEnv('ORCHESTRATOR', 'mock')
    vi.stubEnv('OPENROUTER_API_KEY', 'or-test')
    const asset = referenceAsset()
    const bodies: Array<Record<string, unknown>> = []
    vi.stubGlobal('fetch', openRouterImageBody(bodies))

    try {
      const brand = await app.inject({ method: 'POST', url: '/api/brands', payload: { name: 'M' } })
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
        payload: { campaignId: campaign.json().id, title: 'Vídeo com referência', format: 'video' }
      })

      const res = await app.inject({
        method: 'POST',
        url: `/api/contents/${content.json().id}/thumbnails/art`,
        payload: {
          provider: 'openrouter',
          prompt: 'dark background with fog, no text, no letters',
          referenceAssetId: asset.id,
          width: 1280,
          height: 720
        }
      })

      expect(res.statusCode).toBe(201)
      expect(bodies).toEqual([
        {
          model: 'openai/gpt-image-2',
          prompt: 'dark background with fog, no text, no letters',
          aspect_ratio: '16:9',
          input_references: [
            {
              type: 'image_url',
              image_url: { url: `data:image/png;base64,${PNG_1X1.toString('base64')}` }
            }
          ]
        }
      ])
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })
})
