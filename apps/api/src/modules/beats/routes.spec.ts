import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { openDb, type Db } from '../../storage'
import { SAMPLE_RATE } from './detect'

const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'beats-'))
const previousDataDir = process.env.DATA_DIR

/** 8 s de "kick" a 120 BPM. */
function kicks() {
  const samples = new Float32Array(8 * SAMPLE_RATE)
  for (let t = 0.25; t < 7.8; t += 0.5) {
    const start = Math.round(t * SAMPLE_RATE)
    for (let i = 0; i < 0.1 * SAMPLE_RATE; i++) {
      samples[start + i] = Math.exp(-i / (0.02 * SAMPLE_RATE)) * Math.sin((2 * Math.PI * 70 * i) / SAMPLE_RATE)
    }
  }
  return samples
}

describe('beats api', () => {
  let app: FastifyInstance
  let db: Db
  const decode = vi.fn(async () => kicks())

  beforeAll(async () => {
    process.env.DATA_DIR = tempData
    db = openDb(':memory:')
    app = buildApp({ db, beats: { decode } })
    await app.ready()
    const at = new Date().toISOString()
    const insert = db.prepare(
      `INSERT INTO assets (id, content_id, name, kind, mime, size, width, height, duration_seconds, tags_json, file_name, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    insert.run('m1', null, 'Música', 'audio', 'audio/mpeg', 10, null, null, 8, '[]', 'm1.mp3', at, at)
    insert.run('i1', null, 'Foto', 'image', 'image/png', 10, 10, 10, null, '[]', 'i1.png', at, at)
  })

  afterAll(async () => {
    await app.close()
    process.env.DATA_DIR = previousDataDir
    fs.rmSync(tempData, { recursive: true, force: true })
  })

  it('analisa uma vez e devolve do cache depois', async () => {
    const [first, second] = await Promise.all([
      app.inject({ method: 'GET', url: '/api/assets/m1/beats' }),
      app.inject({ method: 'GET', url: '/api/assets/m1/beats' })
    ])
    expect(first.statusCode).toBe(200)
    expect(second.json()).toEqual(first.json())
    const body = first.json()
    expect(body).toMatchObject({ assetId: 'm1', durationSeconds: 8 })
    expect(Math.abs(body.bpm - 120)).toBeLessThanOrEqual(2)
    expect(body.beats.length).toBeGreaterThanOrEqual(13)

    const again = await app.inject({ method: 'GET', url: '/api/assets/m1/beats' })
    expect(again.json()).toEqual(body)
    expect(decode).toHaveBeenCalledTimes(1)
    expect(fs.existsSync(path.join(tempData, 'cache', 'beats', 'm1.json'))).toBe(true)
  })

  it('recusa imagem e asset inexistente', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/assets/i1/beats' })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/api/assets/nada/beats' })).statusCode).toBe(404)
  })

  it('falha de leitura vira 422 com a mensagem', async () => {
    const at = new Date().toISOString()
    db.prepare(
      `INSERT INTO assets (id, content_id, name, kind, mime, size, width, height, duration_seconds, tags_json, file_name, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run('m2', null, 'Quebrada', 'audio', 'audio/mpeg', 10, null, null, 8, '[]', 'm2.mp3', at, at)
    decode.mockRejectedValueOnce(new Error('FFmpeg não conseguiu ler o áudio'))
    const res = await app.inject({ method: 'GET', url: '/api/assets/m2/beats' })
    expect(res.statusCode).toBe(422)
    expect(res.json().error).toMatch(/FFmpeg/)
  })
})
