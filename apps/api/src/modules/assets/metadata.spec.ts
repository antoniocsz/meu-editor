import { afterAll, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import ffmpegPath from 'ffmpeg-static'
import { readAssetMetadata } from './metadata'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'metadata-test-'))
const videoPath = path.join(dir, 'clip.mp4')

const generated =
  ffmpegPath !== null &&
  spawnSync(
    ffmpegPath,
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=black:s=64x48:d=1',
      '-f',
      'lavfi',
      '-i',
      'anullsrc=r=44100:cl=stereo',
      '-shortest',
      '-c:v',
      'libx264',
      '-c:a',
      'aac',
      videoPath
    ],
    { stdio: 'ignore' }
  ).status === 0

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('readAssetMetadata', () => {
  it('lê largura e altura de imagem', async () => {
    const metadata = await readAssetMetadata(path.join(dir, 'missing.png'), PNG_1X1, 'image/png')
    expect(metadata).toEqual({ width: 1, height: 1, durationSeconds: null })
  })

  it('não bloqueia quando os bytes não são uma imagem válida', async () => {
    const metadata = await readAssetMetadata('', Buffer.from('nope'), 'image/png')
    expect(metadata).toEqual({ width: null, height: null, durationSeconds: null })
  })

  it.skipIf(!generated)('lê dimensões e duração reais de vídeo', async () => {
    const metadata = await readAssetMetadata(videoPath, fs.readFileSync(videoPath), 'video/mp4')
    expect(metadata.width).toBe(64)
    expect(metadata.height).toBe(48)
    expect(metadata.durationSeconds).toBeGreaterThan(0.5)
    expect(metadata.durationSeconds).toBeLessThan(2)
  })
})
