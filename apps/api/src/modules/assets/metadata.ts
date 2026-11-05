import { spawn } from 'node:child_process'
import ffprobeStatic from 'ffprobe-static'
import { imageSize } from 'image-size'

export interface AssetMetadata {
  width: number | null
  height: number | null
  durationSeconds: number | null
}

const EMPTY: AssetMetadata = { width: null, height: null, durationSeconds: null }

function positive(value: unknown): number | null {
  const parsed = typeof value === 'string' ? Number(value) : value
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function imageMetadata(buffer: Buffer): AssetMetadata {
  try {
    const size = imageSize(buffer)
    return {
      width: positive(size.width),
      height: positive(size.height),
      durationSeconds: null
    }
  } catch {
    return EMPTY
  }
}

function probeMetadata(filePath: string, timeoutMs = 5000): Promise<AssetMetadata> {
  const ffprobe = ffprobeStatic?.path
  if (!ffprobe) return Promise.resolve(EMPTY)

  return new Promise((resolve) => {
    const child = spawn(
      ffprobe,
      [
        '-v',
        'error',
        '-show_entries',
        'stream=width,height,duration,codec_type:format=duration',
        '-of',
        'json',
        filePath
      ],
      { shell: false, stdio: ['ignore', 'pipe', 'ignore'] }
    )

    let output = ''
    let settled = false
    const finish = (metadata: AssetMetadata) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(metadata)
    }
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      finish(EMPTY)
    }, timeoutMs)

    child.stdout?.on('data', (chunk) => {
      output = `${output}${chunk}`
    })
    child.on('error', () => finish(EMPTY))
    child.on('close', () => {
      try {
        const parsed = JSON.parse(output) as {
          streams?: Array<{ width?: number; height?: number; duration?: string; codec_type?: string }>
          format?: { duration?: string }
        }
        const video = parsed.streams?.find((stream) => stream.codec_type === 'video')
        const rawDuration = parsed.format?.duration ?? parsed.streams?.[0]?.duration
        const duration = positive(rawDuration)
        finish({
          width: positive(video?.width),
          height: positive(video?.height),
          durationSeconds: duration === null ? null : Math.round(duration * 100) / 100
        })
      } catch {
        finish(EMPTY)
      }
    })
  })
}

/**
 * Metadados são best-effort: um arquivo válido sem metadados legíveis não
 * deve bloquear o upload.
 */
export async function readAssetMetadata(
  filePath: string,
  buffer: Buffer,
  mime: string
): Promise<AssetMetadata> {
  try {
    if (mime.startsWith('image/')) return imageMetadata(buffer)
    if (mime.startsWith('video/') || mime.startsWith('audio/')) {
      return await probeMetadata(filePath)
    }
    return EMPTY
  } catch {
    return EMPTY
  }
}
