import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import { buildApp } from '../../apps/api/src/server'
import { openDb } from '../../apps/api/src/storage'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-e2e-'))
process.env.DATA_DIR = dataDir
process.env.RENDER_MODE = 'mock'
process.env.LOG_LEVEL = 'silent'
process.env.ORCHESTRATOR = 'mock'

const app = buildApp({ db: openDb(':memory:') })

async function call<T = any>(method: string, url: string, payload?: unknown): Promise<T> {
  const res = await app.inject({ method: method as any, url, payload: payload as any })
  if (res.statusCode >= 400) {
    throw new Error(`${method} ${url} -> ${res.statusCode}: ${res.body}`)
  }
  return res.json() as T
}

async function waitForJob(id: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const job = await call('GET', `/api/render-jobs/${id}`)
    if (job.status === 'done' || job.status === 'error') return job
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error(`render ${id} não terminou`)
}

function makeVideoAsset(): Buffer {
  const source = path.join(dataDir, 'clip-src.mp4')
  const result = ffmpegPath
    ? spawnSync(
        ffmpegPath,
        ['-y', '-f', 'lavfi', '-i', 'color=c=black:s=64x48:d=2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', source],
        { stdio: 'ignore' }
      )
    : null
  if (!result || result.status !== 0) throw new Error('ffmpeg indisponivel para o e2e')

  const boundary = '----e2e-video'
  const crlf = String.fromCharCode(13, 10)
  return Buffer.concat([
    Buffer.from(
      `--${boundary}${crlf}Content-Disposition: form-data; name="name"${crlf}${crlf}Clipe E2E${crlf}`
    ),
    Buffer.from(
      `--${boundary}${crlf}Content-Disposition: form-data; name="kind"${crlf}${crlf}video${crlf}`
    ),
    Buffer.from(
      `--${boundary}${crlf}Content-Disposition: form-data; name="file"; filename="clip.mp4"${crlf}Content-Type: video/mp4${crlf}${crlf}`
    ),
    fs.readFileSync(source),
    Buffer.from(`${crlf}--${boundary}--${crlf}`)
  ])
}

async function main() {
  await app.ready()

  const health = await call('GET', '/health')
  assert.equal(health.status, 'ok')

  const brand = await call('POST', '/api/brands', { name: 'Marca E2E' })
  const product = await call('POST', '/api/products', { brandId: brand.id, name: 'Produto E2E' })
  const campaign = await call('POST', '/api/campaigns', {
    productId: product.id,
    name: 'Campanha E2E',
    channels: ['tiktok', 'youtube']
  })
  const content = await call('POST', '/api/contents', {
    campaignId: campaign.id,
    title: 'Vídeo E2E',
    format: 'video'
  })

  const generated = await call('POST', '/api/image-providers/generate', {
    provider: 'manual',
    prompt: 'capa do vídeo e2e',
    contentId: content.id
  })
  assert.equal(generated.status, 'done')
  assert.ok(generated.assetId)

  const assetFile = await app.inject({ method: 'GET', url: `/api/assets/${generated.assetId}/file` })
  assert.equal(assetFile.statusCode, 200)

  const boundary = '----e2e-video'
  const uploaded = await app.inject({
    method: 'POST',
    url: '/api/assets',
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: makeVideoAsset()
  })
  if (uploaded.statusCode !== 201) console.error('upload falhou:', uploaded.statusCode, uploaded.body)
  assert.equal(uploaded.statusCode, 201)
  const videoAsset = uploaded.json()
  assert.equal(videoAsset.kind, 'video')
  assert.equal(videoAsset.width, 64)
  assert.equal(videoAsset.height, 48)
  assert.ok(videoAsset.durationSeconds >= 1.5)

  const script = await call('POST', `/api/contents/${content.id}/scripts`, {
    hook: 'Hook E2E',
    body: 'Corpo E2E',
    cta: 'CTA E2E'
  })
  assert.equal(script.version, 1)

  const scene = await call('POST', `/api/contents/${content.id}/scenes`, {
    title: 'Cena E2E',
    durationSeconds: 3
  })
  assert.ok(scene.id)

  const thumbnail = await call('POST', `/api/contents/${content.id}/thumbnails`, {
    name: 'Thumb E2E',
    config: { title: 'Capa', backgroundColor: '#111111' }
  })
  assert.ok(thumbnail.id)

  const run = await call('POST', '/api/agent-runs', {
    contentId: content.id,
    skill: 'scriptwriter',
    prompt: 'roteiro e2e'
  })
  assert.equal(run.status, 'done')

  await call('PUT', `/api/contents/${content.id}/video`, {
    clips: [
      {
        id: 'clip-1',
        assetId: videoAsset.id,
        name: 'Cena E2E',
        trimStart: 0,
        trimEnd: 2,
        volume: 1
      }
    ],
    captions: [{ id: 'cap-1', text: 'Legenda E2E', start: 0, end: 2 }],
    overlays: [{ id: 'ov-1', text: 'CTA', start: 0.5, end: 1.5, position: 'bottom' }]
  })

  const render = await call('POST', `/api/contents/${content.id}/render`, { format: '9:16' })
  assert.equal(render.status, 'queued')
  const finished = await waitForJob(render.id)
  assert.equal(finished.status, 'done')

  const video = await app.inject({ method: 'GET', url: `/api/render-jobs/${finished.id}/file` })
  assert.equal(video.statusCode, 200)
  assert.ok(video.rawPayload.length > 0)

  const pkg = await call('GET', `/api/render-jobs/${finished.id}/package`)
  assert.equal(pkg.format, '9:16')
  assert.ok(pkg.platforms.includes('tiktok'))

  console.log('✅ e2e studio-mvp ok:', {
    brand: brand.name,
    asset: generated.assetId,
    script: script.version,
    scenes: 1,
    thumbnail: thumbnail.name,
    render: finished.status,
    package: pkg.platforms.length
  })
}

async function run() {
  try {
    await main()
  } finally {
    await app.close()
    fs.rmSync(dataDir, { recursive: true, force: true })
  }
}

run().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
