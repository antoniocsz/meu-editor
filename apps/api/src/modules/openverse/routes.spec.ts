import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb, type Db } from '../../storage'
import { isBlockedUrl } from './client'

const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'openverse-'))
const previousDataDir = process.env.DATA_DIR

const IMAGE_ID = '11111111-2222-3333-4444-555555555555'
const AUDIO_ID = '66666666-7777-8888-9999-000000000000'
const EVIL_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
const FAKE_ID = 'ffffffff-ffff-ffff-ffff-ffffffffffff'

/** PNG 1×1 válido. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

const detail = (id: string, url: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: 'Xícara de café',
  url,
  creator: 'Fulana',
  creator_url: 'https://example.org/fulana',
  license: 'by',
  license_version: '4.0',
  license_url: 'https://creativecommons.org/licenses/by/4.0/',
  foreign_landing_url: 'https://example.org/foto',
  attribution: '"Xícara de café" by Fulana is licensed under CC BY 4.0.',
  source: 'flickr',
  ...extra
})

const requested: string[] = []
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function fakeFetch(url: string): Promise<Response> {
  requested.push(url)
  if (url.startsWith('https://api.openverse.org/v1/images/?')) {
    return json({
      result_count: 2,
      page_count: 1,
      page: 1,
      results: [detail(IMAGE_ID, 'https://cdn.example.org/a.png'), { ...detail(EVIL_ID, 'x'), mature: true }]
    })
  }
  if (url === `https://api.openverse.org/v1/images/${IMAGE_ID}/`) return json(detail(IMAGE_ID, 'https://cdn.example.org/redirect'))
  if (url === 'https://cdn.example.org/redirect') return new Response(null, { status: 302, headers: { location: '/a.png' } })
  if (url === 'https://cdn.example.org/a.png') return new Response(PNG, { status: 200 })
  if (url === `https://api.openverse.org/v1/images/${IMAGE_ID}/thumb/`) return new Response(PNG, { status: 200 })
  if (url === `https://api.openverse.org/v1/audio/${AUDIO_ID}/`) return json(detail(AUDIO_ID, 'https://cdn.example.org/not-audio'))
  if (url === 'https://cdn.example.org/not-audio') return new Response(PNG, { status: 200 })
  if (url === `https://api.openverse.org/v1/images/${EVIL_ID}/`) return json(detail(EVIL_ID, 'http://169.254.169.254/latest/meta-data'))
  if (url === `https://api.openverse.org/v1/images/${FAKE_ID}/`) return json({ detail: 'Not found' }, 404)
  throw new Error(`requisição inesperada: ${url}`)
}

describe('openverse api', () => {
  let app: FastifyInstance
  let db: Db

  beforeAll(async () => {
    process.env.DATA_DIR = tempData
    db = openDb(':memory:')
    app = buildApp({ db, openverse: { fetch: fakeFetch } })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    process.env.DATA_DIR = previousDataDir
    fs.rmSync(tempData, { recursive: true, force: true })
  })

  it('busca com filtro comercial por padrão e esconde conteúdo adulto', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/openverse/search?kind=image&q=caf%C3%A9' })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.results).toHaveLength(1)
    expect(body.results[0]).toMatchObject({ id: IMAGE_ID, title: 'Xícara de café', creator: 'Fulana', license: 'by' })
    const searched = new URL(requested.find((url) => url.includes('/images/?'))!)
    expect(searched.searchParams.get('license_type')).toBe('commercial,modification')
    expect(searched.searchParams.get('mature')).toBe('false')
  })

  it('recusa busca vazia e tipo inválido', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/openverse/search?kind=image&q=' })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/api/openverse/search?kind=video&q=x' })).statusCode).toBe(400)
  })

  it('importa seguindo o redirecionamento e guarda o crédito no asset', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/openverse/import', payload: { kind: 'image', id: IMAGE_ID } })
    expect(res.statusCode).toBe(201)
    const asset = res.json()
    expect(asset).toMatchObject({ name: 'Xícara de café', kind: 'image', mime: 'image/png', tags: ['openverse'] })
    expect(asset.credit).toMatchObject({
      source: 'openverse',
      sourceId: IMAGE_ID,
      creator: 'Fulana',
      license: 'by',
      licenseVersion: '4.0',
      attribution: '"Xícara de café" by Fulana is licensed under CC BY 4.0.'
    })
    const listed = (await app.inject({ method: 'GET', url: '/api/assets' })).json()
    expect(listed[0].credit.creator).toBe('Fulana')
  })

  it('recusa arquivo que não é do tipo pedido', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/openverse/import', payload: { kind: 'audio', id: AUDIO_ID } })
    expect(res.statusCode).toBe(415)
  })

  it('não baixa de endereço interno, mesmo vindo do Openverse', async () => {
    const before = requested.length
    const res = await app.inject({ method: 'POST', url: '/api/openverse/import', payload: { kind: 'image', id: EVIL_ID } })
    expect(res.statusCode).toBe(422)
    expect(requested.slice(before).some((url) => url.includes('169.254'))).toBe(false)
  })

  it('id inexistente vira 404 e id fora do formato é recusado', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/openverse/import', payload: { kind: 'image', id: FAKE_ID } })).statusCode).toBe(404)
    expect(
      (await app.inject({ method: 'POST', url: '/api/openverse/import', payload: { kind: 'image', id: '../../etc' } })).statusCode
    ).toBe(400)
  })

  it('miniatura passa pela API só com id válido', async () => {
    const ok = await app.inject({ method: 'GET', url: `/api/openverse/image/${IMAGE_ID}/thumb` })
    expect(ok.statusCode).toBe(200)
    expect(ok.headers['content-type']).toBe('image/png')
    expect((await app.inject({ method: 'GET', url: '/api/openverse/image/nada/thumb' })).statusCode).toBe(400)
  })
})

describe('isBlockedUrl', () => {
  it.each([
    ['http://localhost:3000/x', true],
    ['http://127.0.0.1/x', true],
    ['http://10.0.0.5/x', true],
    ['http://192.168.1.1/x', true],
    ['http://[::1]/x', true],
    ['http://[::ffff:127.0.0.1]/x', true],
    ['file:///etc/passwd', true],
    ['https://user:pass@example.org/x', true],
    ['https://live.staticflickr.com/a.jpg', false],
    ['http://upload.wikimedia.org/a.png', false]
  ])('%s → %s', (url, blocked) => {
    expect(isBlockedUrl(url)).toBe(blocked)
  })
})
