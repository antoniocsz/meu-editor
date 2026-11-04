import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb, assetsRoot } from '../../storage'

const tmpdir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'assets-test-'))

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
      payload: multipart(boundary, 'capa.png', 'image/png', Buffer.from('fake-png'))
    })
    expect(res.statusCode).toBe(201)
    const body = res.json()
    assetId = body.id
    expect(body.kind).toBe('image')
    expect(body.size).toBe(8)
    fileName = fs.readdirSync(assetsRoot())[0]!
  })

  it('lista e baixa o arquivo', async () => {
    const list = await app.inject({ method: 'GET', url: '/api/assets?kind=image' })
    expect(list.json()).toHaveLength(1)

    const file = await app.inject({ method: 'GET', url: `/api/assets/${assetId}/file` })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toContain('image/png')
    expect(file.rawPayload.toString()).toBe('fake-png')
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

  it('remove asset e arquivo', async () => {
    const del = await app.inject({ method: 'DELETE', url: `/api/assets/${assetId}` })
    expect(del.statusCode).toBe(204)
    expect(fs.existsSync(path.join(assetsRoot(), fileName))).toBe(false)
  })
})
