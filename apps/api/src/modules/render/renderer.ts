import fs from 'node:fs'
import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import type { RenderFormat, RenderJob, VideoProject } from '@saas/contracts'
import type { Db } from '../../storage'
import { assetFilePath, dataRoot } from '../../storage'
import { getAssetFile } from '../assets/repository'
import { getVideoProject } from '../video/repository'
import { updateRenderJob } from './repository'

export const FORMATS: Record<RenderFormat, [number, number]> = {
  '9:16': [1080, 1920],
  '16:9': [1920, 1080],
  '1:1': [1080, 1080]
}

const now = () => new Date().toISOString()

function escapeFilterPath(value: string) {
  return value.replace(/\\/g, '/').replace(/:/g, '\\:')
}

function fontOption() {
  const windowsFont = 'C:/Windows/Fonts/arialbd.ttf'
  if (process.platform === 'win32' && fs.existsSync(windowsFont)) {
    return `fontfile=${escapeFilterPath(windowsFont)}`
  }
  return "font='Sans'"
}

export function buildFilter(project: VideoProject, width: number, height: number, exportDir: string, jobId: string) {
  const parts: string[] = []
  const labels: string[] = []

  project.clips.forEach((clip, index) => {
    if (clip.trimEnd <= clip.trimStart) {
      throw new Error(`clipe ${clip.name} com trim inválido`)
    }
    labels.push(`[v${index}]`)
    parts.push(
      `[${index}:v]trim=start=${clip.trimStart}:end=${clip.trimEnd},setpts=PTS-STARTPTS,` +
        `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1[v${index}]`
    )
  })

  if (labels.length > 1) {
    parts.push(`${labels.join('')}concat=n=${labels.length}:v=1:a=0[base]`)
  } else {
    parts.push('[v0]null[base]')
  }

  const draw: string[] = []
  const font = fontOption()

  project.captions.forEach((caption, index) => {
    const file = `cap-${jobId}-${index}.txt`
    fs.writeFileSync(path.join(exportDir, file), caption.text, 'utf8')
    draw.push(
      `drawtext=textfile=${file}:${font}:fontsize=48:fontcolor=white:` +
        'box=1:boxcolor=black@0.5:boxborderw=12:x=(w-text_w)/2:y=h-th-80:' +
        `enable='between(t,${caption.start},${caption.end})'`
    )
  })

  project.overlays.forEach((overlay, index) => {
    const file = `ov-${jobId}-${index}.txt`
    fs.writeFileSync(path.join(exportDir, file), overlay.text, 'utf8')
    const y =
      overlay.position === 'top' ? '80' : overlay.position === 'center' ? '(h-th)/2' : 'h-th-80'
    draw.push(
      `drawtext=textfile=${file}:${font}:fontsize=56:fontcolor=white:` +
        `box=1:boxcolor=black@0.35:boxborderw=12:x=(w-text_w)/2:y=${y}:` +
        `enable='between(t,${overlay.start},${overlay.end})'`
    )
  })

  if (draw.length > 0) {
    parts.push(`[base]${draw.join(',')}[vout]`)
  } else {
    parts.push('[base]null[vout]')
  }

  return parts.join(';')
}

export function exportDirFor(contentId: string) {
  return path.join(dataRoot(), 'exports', contentId)
}

export function exportPackage(db: Db, contentId: string, format: RenderFormat, project: VideoProject) {
  return {
    contentId,
    format,
    generatedAt: now(),
    clips: project.clips,
    captions: project.captions,
    overlays: project.overlays,
    audioAssetId: project.audioAssetId,
    platforms: ['tiktok', 'reels', 'shorts', 'youtube', 'instagram']
  }
}

export interface RenderOptions {
  signal?: AbortSignal
  timeoutMs?: number
}

function safeUpdate(db: Db, id: string, patch: Parameters<typeof updateRenderJob>[2]) {
  try {
    updateRenderJob(db, id, patch)
  } catch {
    // O banco pode ter fechado durante o shutdown; não derruba o processo.
  }
}

function killProcessTree(child: ChildProcess) {
  if (!child.pid) return
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { shell: false, stdio: 'ignore' })
    return
  }
  child.kill('SIGKILL')
}

export async function executeRender(
  db: Db,
  job: RenderJob,
  options: RenderOptions = {}
): Promise<void> {
  const project = getVideoProject(db, job.contentId)
  if (project.clips.length === 0) {
    safeUpdate(db, job.id, { status: 'error', error: 'timeline sem clipes' })
    return
  }

  const [width, height] = FORMATS[job.format]!
  const exportDir = exportDirFor(job.contentId)
  fs.mkdirSync(exportDir, { recursive: true })
  const outputFile = `${job.id}.mp4`
  const outputPath = path.join(exportDir, outputFile)

  if (process.env.RENDER_MODE === 'mock') {
    if (options.signal?.aborted) {
      safeUpdate(db, job.id, { status: 'error', error: 'render interrompido' })
      return
    }
    fs.writeFileSync(outputPath, 'mock-video')
    fs.writeFileSync(
      path.join(exportDir, `${job.id}.json`),
      JSON.stringify(exportPackage(db, job.contentId, job.format, project), null, 2)
    )
    safeUpdate(db, job.id, { status: 'done', outputPath })
    return
  }

  safeUpdate(db, job.id, { status: 'running' })

  try {
    const clipPaths = project.clips.map((clip) => assetFilePath(getAssetFile(db, clip.assetId)))
    const audioPath = project.audioAssetId
      ? assetFilePath(getAssetFile(db, project.audioAssetId))
      : null
    const filter = buildFilter(project, width, height, exportDir, job.id)

    const args = ['-y']
    for (const clip of clipPaths) args.push('-i', clip)
    if (audioPath) {
      args.push('-i', audioPath)
      const audioIndex = clipPaths.length
      args.push(
        '-filter_complex',
        `${filter};[${audioIndex}:a]volume=${project.audioVolume}[a]`,
        '-map',
        '[vout]',
        '-map',
        '[a]',
        '-shortest'
      )
    } else {
      args.push('-filter_complex', filter, '-map', '[vout]', '-an')
    }
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outputFile
    )

    fs.writeFileSync(
      path.join(exportDir, `${job.id}.json`),
      JSON.stringify(exportPackage(db, job.contentId, job.format, project), null, 2)
    )

    if (!ffmpegPath) throw new Error('ffmpeg-static não disponível')
    const child = spawn(ffmpegPath, args, { cwd: exportDir, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr?.on('data', (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-2000)
    })

    await new Promise<void>((resolve) => {
      let settled = false
      let timer: NodeJS.Timeout | null = null

      const finish = (patch: Parameters<typeof updateRenderJob>[2]) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        options.signal?.removeEventListener('abort', onAbort)
        safeUpdate(db, job.id, patch)
        resolve()
      }

      const onAbort = () => {
        killProcessTree(child)
        finish({ status: 'error', error: 'render interrompido' })
      }

      if (options.signal?.aborted) {
        onAbort()
        return
      }
      options.signal?.addEventListener('abort', onAbort, { once: true })

      if (options.timeoutMs && options.timeoutMs > 0) {
        timer = setTimeout(() => {
          killProcessTree(child)
          finish({
            status: 'error',
            error: `render excedeu o tempo limite de ${Math.round(options.timeoutMs! / 1000)}s`
          })
        }, options.timeoutMs)
      }

      child.on('error', (err) => finish({ status: 'error', error: err.message }))
      child.on('close', (code) => {
        if (code === 0) finish({ status: 'done', outputPath, error: null })
        else finish({ status: 'error', error: stderr || `ffmpeg saiu com ${code}` })
      })
    })
  } catch (err) {
    safeUpdate(db, job.id, {
      status: 'error',
      error: err instanceof Error ? err.message : String(err)
    })
  }
}
