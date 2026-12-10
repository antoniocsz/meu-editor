import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { parseByteRange } from './routes'
import { openDb, assetsRoot } from '../../storage'

const tmpdir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'assets-test-'))

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)

describe('assets api', () => {
  let app: FastifyInstance
  let dataDir: string
  const previous = process.env.DATA_DIR
  let assetId: string
  let fileName: string

  beforeAll(async () => {
    dataDir = tmpdir()
    process.env.DATA_DIR = dataDir
    app = buildApp({ db: openDb(':memory:') })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    if (previous === undefined) delete process.env.DATA_DIR
    else process.env.DATA_DIR = previous
    fs.rmSync(dataDir, { recursive: true, force: true })
  })

  function multipart(boundary: string, filename: string, mime: string, body: Buffer) {
    return Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`
      ),
      body,
      Buffer.from(`\r\n--${boundary}--\r\n`)
    ])
  }

  it('faz upload de imagem', async () => {
    const boundary = '----assets-test'
    const res = await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: multipart(boundary, 'capa.png', 'image/png', PNG_1X1)
    })
    expect(res.statusCode).toBe(201)
    const body = res.json()
    assetId = body.id
    expect(body.kind).toBe('image')
    expect(body.size).toBe(PNG_1X1.length)
    expect(body.width).toBe(1)
    expect(body.height).toBe(1)
    expect(body.durationSeconds).toBeNull()
    fileName = fs.readdirSync(assetsRoot())[0]!
  })

  it('lista e baixa o arquivo', async () => {
    const list = await app.inject({ method: 'GET', url: '/api/assets?kind=image' })
    expect(list.json()).toHaveLength(1)

    const file = await app.inject({ method: 'GET', url: `/api/assets/${assetId}/file` })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toContain('image/png')
    expect(file.headers['x-content-type-options']).toBe('nosniff')
    expect(String(file.headers['content-disposition'])).toContain('inline')
    expect(file.rawPayload.equals(PNG_1X1)).toBe(true)
    expect(file.headers['accept-ranges']).toBe('bytes')
    expect(Number(file.headers['content-length'])).toBe(PNG_1X1.length)
  })

  it('serve faixas de bytes (Range) para o player buscar no vídeo', async () => {
    const part = await app.inject({
      method: 'GET',
      url: `/api/assets/${assetId}/file`,
      headers: { range: 'bytes=4-9' }
    })
    expect(part.statusCode).toBe(206)
    expect(part.headers['content-range']).toBe(`bytes 4-9/${PNG_1X1.length}`)
    expect(part.rawPayload.equals(PNG_1X1.subarray(4, 10))).toBe(true)

    const outside = await app.inject({
      method: 'GET',
      url: `/api/assets/${assetId}/file`,
      headers: { range: `bytes=${PNG_1X1.length}-` }
    })
    expect(outside.statusCode).toBe(416)
    expect(outside.headers['content-range']).toBe(`bytes */${PNG_1X1.length}`)
  })

  it('atualiza metadados', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/assets/${assetId}`,
      payload: { name: 'Capa nova', tags: ['capa', 'thumb'] }
    })
    expect(res.json().name).toBe('Capa nova')
    expect(res.json().tags).toEqual(['capa', 'thumb'])

    const byTag = await app.inject({ method: 'GET', url: '/api/assets?tag=thumb' })
    expect(byTag.json()).toHaveLength(1)
  })

  it('rejeita HTML e bytes falsos com MIME mentiroso', async () => {
    const boundary = '----assets-html'
    const html = await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: multipart(boundary, 'x.png', 'image/png', Buffer.from('<html><script>alert(1)</script>'))
    })
    expect(html.statusCode).toBe(415)

    const fake = await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: multipart(boundary, 'fake.png', 'image/png', Buffer.from('not-a-png'))
    })
    expect(fake.statusCode).toBe(415)
  })

  it('pagina com limit/offset e rejeita limit inválido', async () => {
    const boundary = '----assets-page'
    const second = await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: multipart(boundary, 'segunda.png', 'image/png', PNG_1X1)
    })
    expect(second.statusCode).toBe(201)
    const secondId = second.json().id

    const firstPage = await app.inject({ method: 'GET', url: '/api/assets?limit=1' })
    expect(firstPage.statusCode).toBe(200)
    expect(firstPage.json()).toHaveLength(1)

    const nextPage = await app.inject({ method: 'GET', url: '/api/assets?limit=1&offset=1' })
    expect(nextPage.statusCode).toBe(200)
    expect(nextPage.json()).toHaveLength(1)
    expect(nextPage.json()[0].id).not.toBe(firstPage.json()[0].id)
    expect([firstPage.json()[0].id, nextPage.json()[0].id]).toContain(secondId)

    const invalid = await app.inject({ method: 'GET', url: '/api/assets?limit=0' })
    expect(invalid.statusCode).toBe(400)
  })

  it('remove asset e arquivo', async () => {
    const del = await app.inject({ method: 'DELETE', url: `/api/assets/${assetId}` })
    expect(del.statusCode).toBe(204)
    expect(fs.existsSync(path.join(assetsRoot(), fileName))).toBe(false)
  })
})

describe('parseByteRange', () => {
  it('interpreta faixas abertas, de sufixo e inválidas', () => {
    expect(parseByteRange(undefined, 100)).toBeNull()
    expect(parseByteRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 })
    expect(parseByteRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 })
    expect(parseByteRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 })
    expect(parseByteRange('bytes=50-500', 100)).toEqual({ start: 50, end: 99 })
    expect(parseByteRange('bytes=100-', 100)).toBe('invalid')
    expect(parseByteRange('bytes=9-3', 100)).toBe('invalid')
    expect(parseByteRange('bytes=0-1,5-9', 100)).toBeNull()
  })
})
