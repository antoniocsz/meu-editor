import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../../server'
import { assetFilePath, openDb, type Db } from '../../storage'
import { parseMeanVolume } from './voice'

const tempData = fs.mkdtempSync(path.join(os.tmpdir(), 'avatars-'))
const previousDataDir = process.env.DATA_DIR

/** PNG 1×1 válido. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

/** Gera um áudio de teste com o FFmpeg embutido (o mesmo formato que o navegador grava). */
function audio(source: string, seconds: number, ext = 'webm', codec = 'libopus'): Buffer {
  const out = path.join(tempData, `fixture-${Math.random().toString(36).slice(2)}.${ext}`)
  execFileSync(ffmpegPath as unknown as string, [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `${source}:duration=${seconds}`,
    '-c:a', codec, out
  ])
  return fs.readFileSync(out)
}

const BOUNDARY = '----avatar-test'
function multipart(filename: string, mime: string, body: Buffer) {
  return Buffer.concat([
    Buffer.from(
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`
    ),
    body,
    Buffer.from(`\r\n--${BOUNDARY}--\r\n`)
  ])
}

describe('avatares', () => {
  let app: FastifyInstance
  let db: Db
  let tone: Buffer

  beforeAll(async () => {
    process.env.DATA_DIR = tempData
    db = openDb(':memory:')
    app = buildApp({ db })
    await app.ready()
    tone = audio('sine=frequency=220', 4)
  })

  afterAll(async () => {
    await app.close()
    process.env.DATA_DIR = previousDataDir
    fs.rmSync(tempData, { recursive: true, force: true })
  })

  const create = async (name = 'Bonequinho') =>
    (await app.inject({ method: 'POST', url: '/api/avatars', payload: { name } })).json()

  const sendSample = (id: string, body: Buffer, filename = 'gravacao.webm', mime = 'audio/webm') =>
    app.inject({
      method: 'POST',
      url: `/api/avatars/${id}/voice-samples`,
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
      payload: multipart(filename, mime, body)
    })

  it('cria, lista, renomeia e remove um avatar', async () => {
    const avatar = await create('  Tonho  ')
    expect(avatar).toMatchObject({ name: 'Tonho', imageAssetId: null, voiceSamples: [], voiceSeconds: 0 })
    expect((await app.inject({ method: 'GET', url: '/api/avatars' })).json().map((a: { id: string }) => a.id)).toContain(avatar.id)

    const renamed = await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { name: 'Tonho 2' } })
    expect(renamed.json().name).toBe('Tonho 2')

    expect((await app.inject({ method: 'DELETE', url: `/api/avatars/${avatar.id}` })).statusCode).toBe(204)
    expect((await app.inject({ method: 'GET', url: `/api/avatars/${avatar.id}` })).statusCode).toBe(404)
  })

  it('recusa nome vazio e campos desconhecidos', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/avatars', payload: { name: '' } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/api/avatars', payload: { name: '   ' } })).statusCode).toBe(400)
    const avatar = await create()
    expect((await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { cor: 'azul' } })).statusCode).toBe(400)
  })

  it('aceita só imagem como imagem do avatar e solta a imagem quando ela é apagada', async () => {
    const avatar = await create()
    const image = await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
      payload: multipart('rosto.png', 'image/png', PNG)
    })
    const imageId = image.json().id
    const set = await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { imageAssetId: imageId } })
    expect(set.json().imageAssetId).toBe(imageId)

    const withVoice = (await sendSample(avatar.id, tone)).json()
    const audioId = withVoice.voiceSamples[0].assetId
    const wrong = await app.inject({ method: 'PATCH', url: `/api/avatars/${avatar.id}`, payload: { imageAssetId: audioId } })
    expect(wrong.statusCode).toBe(400)
    expect(wrong.json().error).toContain('imagem')

    await app.inject({ method: 'DELETE', url: `/api/assets/${imageId}` })
    expect((await app.inject({ method: 'GET', url: `/api/avatars/${avatar.id}` })).json().imageAssetId).toBeNull()
  })

  it('converte a gravação do navegador para WAV mono e guarda na Biblioteca', async () => {
    const avatar = await create('Narrador')
    const res = await sendSample(avatar.id, tone)
    expect(res.statusCode).toBe(201)
    const body = res.json()
    expect(body.voiceSamples).toHaveLength(1)
    expect(body.voiceSamples[0].name).toBe('Voz de Narrador 1.wav')
    expect(body.voiceSeconds).toBeGreaterThan(3.8)
    expect(body.voiceSeconds).toBeLessThan(4.2)

    const asset = (await app.inject({ method: 'GET', url: `/api/assets/${body.voiceSamples[0].assetId}` })).json()
    expect(asset).toMatchObject({ kind: 'audio', mime: 'audio/wav', tags: ['voz', 'avatar'] })
    const file = (await app.inject({ method: 'GET', url: `/api/assets/${asset.id}/file` })).rawPayload
    expect(file.subarray(0, 4).toString()).toBe('RIFF')
    expect(file.readUInt16LE(22)).toBe(1) // mono
    expect(file.readUInt32LE(24)).toBe(44100)

    const second = (await sendSample(avatar.id, audio('sine=frequency=330', 3.5, 'mp3', 'libmp3lame'), 'pronta.mp3', 'audio/mpeg')).json()
    expect(second.voiceSamples.map((s: { name: string }) => s.name)).toEqual(['Voz de Narrador 1.wav', 'Voz de Narrador 2.wav'])
  })

  it('recusa arquivo que não é áudio, gravação curta e gravação sem som', async () => {
    const avatar = await create()
    const before = fs.readdirSync(path.dirname(assetFilePath('x'))).length

    const image = await sendSample(avatar.id, PNG, 'x.png', 'image/png')
    expect(image.statusCode).toBe(415)

    const short = await sendSample(avatar.id, audio('sine=frequency=220', 1))
    expect(short.statusCode).toBe(422)
    expect(short.json().error).toContain('curta demais')

    const silent = await sendSample(avatar.id, audio('anullsrc=r=48000:cl=mono', 5))
    expect(silent.statusCode).toBe(422)
    expect(silent.json().error).toContain('quase sem som')

    const broken = await sendSample(avatar.id, Buffer.concat([tone.subarray(0, 64), Buffer.alloc(64)]))
    expect([415, 422]).toContain(broken.statusCode)

    // Nada recusado fica no disco nem na lista do avatar.
    expect(fs.readdirSync(path.dirname(assetFilePath('x'))).length).toBe(before)
    expect((await app.inject({ method: 'GET', url: `/api/avatars/${avatar.id}` })).json().voiceSamples).toEqual([])
  })

  it('apaga a amostra só pelo avatar dono e mantém as gravações quando o avatar é removido', async () => {
    const owner = await create('Dono')
    const other = await create('Outro')
    const sampleId = (await sendSample(owner.id, tone)).json().voiceSamples[0].assetId

    const foreign = await app.inject({ method: 'DELETE', url: `/api/avatars/${other.id}/voice-samples/${sampleId}` })
    expect(foreign.statusCode).toBe(404)

    const kept = (await sendSample(owner.id, tone)).json().voiceSamples[1].assetId
    expect((await app.inject({ method: 'DELETE', url: `/api/avatars/${owner.id}/voice-samples/${sampleId}` })).statusCode).toBe(204)
    expect((await app.inject({ method: 'GET', url: `/api/assets/${sampleId}` })).statusCode).toBe(404)

    await app.inject({ method: 'DELETE', url: `/api/avatars/${owner.id}` })
    expect((await app.inject({ method: 'GET', url: `/api/assets/${kept}` })).statusCode).toBe(200)
  })

  it('lê o volume médio do volumedetect', () => {
    expect(parseMeanVolume('[Parsed_volumedetect_0] mean_volume: -23.4 dB\n max_volume: -3.0 dB')).toBe(-23.4)
    expect(parseMeanVolume('mean_volume: -inf dB')).toBe(-100)
    expect(parseMeanVolume('sem nada')).toBeNull()
  })
})
