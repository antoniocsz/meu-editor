import fs from 'node:fs'
import { spawn } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import type { VideoClip } from '@saas/contracts'
import type { Silence } from './captions'

export interface AudioSource {
  /** Caminho do arquivo do clipe. */
  file: string
  trimStart: number
  trimEnd: number
  hasAudio: boolean
}

export type AudioTarget = 'wav' | 'mp3'

/** 16 kHz mono: o que os dois motores esperam; MP3 a 48 kbit/s cabe ~70 min nos 25 MB da OpenAI. */
const SAMPLE_RATE = 16000

const seconds = (value: number) => Number(value.toFixed(3))

/** Duração do áudio montado (soma dos trechos, como no vídeo final). */
export function timelineSeconds(clips: Pick<VideoClip, 'trimStart' | 'trimEnd'>[]): number {
  return clips.reduce((total, clip) => total + Math.max(0, clip.trimEnd - clip.trimStart), 0)
}

/**
 * Argumentos do FFmpeg que montam o áudio da timeline: cada clipe cortado no trim, na ordem da
 * timeline, e silêncio no lugar de clipe sem áudio — assim o tempo de cada palavra já sai no
 * tempo do vídeo final. A trilha de música fica de fora (não é fala).
 */
export function buildExtractArgs(sources: AudioSource[], output: string, target: AudioTarget): string[] {
  if (sources.length === 0) throw new Error('timeline sem clipes')
  const args = ['-y', '-hide_banner', '-loglevel', 'error']
  const parts: string[] = []
  const labels: string[] = []
  let input = 0

  sources.forEach((source, index) => {
    const duration = seconds(source.trimEnd - source.trimStart)
    if (duration <= 0) throw new Error(`clipe ${index + 1} com trim inválido`)
    if (source.hasAudio) {
      args.push('-i', source.file)
      parts.push(
        `[${input}:a]atrim=start=${seconds(source.trimStart)}:end=${seconds(source.trimEnd)},` +
          `asetpts=PTS-STARTPTS,aresample=${SAMPLE_RATE},aformat=sample_fmts=s16:channel_layouts=mono,` +
          `apad=whole_dur=${duration},atrim=0:${duration}[a${index}]`
      )
      input += 1
    } else {
      parts.push(`anullsrc=r=${SAMPLE_RATE}:cl=mono:d=${duration},aformat=sample_fmts=s16[a${index}]`)
    }
    labels.push(`[a${index}]`)
  })

  parts.push(`${labels.join('')}concat=n=${labels.length}:v=0:a=1[out]`)
  args.push('-filter_complex', parts.join(';'), '-map', '[out]', '-ac', '1', '-ar', String(SAMPLE_RATE))
  if (target === 'mp3') args.push('-c:a', 'libmp3lame', '-b:a', '48k')
  else args.push('-c:a', 'pcm_s16le')
  args.push(output)
  return args
}

/** Roda o FFmpeg com teto de tempo; rejeita com o fim do stderr para o erro ser legível. */
export function runFfmpeg(args: string[], timeoutMs = 120_000): Promise<string> {
  const bin = process.env.FFMPEG_PATH || ffmpegPath
  if (!bin) return Promise.reject(new Error('FFmpeg não encontrado'))
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { shell: false, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    let log = ''
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.stderr?.on('data', (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-2000)
      log = `${log}${chunk}`.slice(-200_000)
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve(log)
      else reject(new Error(`FFmpeg falhou ao extrair o áudio (${code}): ${stderr.trim().slice(-300)}`))
    })
  })
}

export async function extractTimelineAudio(sources: AudioSource[], output: string, target: AudioTarget) {
  await runFfmpeg(buildExtractArgs(sources, output, target))
  if (!fs.existsSync(output)) throw new Error('FFmpeg não gerou o áudio')
}

/** Lê os trechos de silêncio do log do `silencedetect`. */
export function parseSilences(log: string): Silence[] {
  const silences: Silence[] = []
  let start: number | null = null
  for (const match of log.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    const value = Math.max(0, Number(match[2]))
    if (match[1] === 'start') start = value
    else if (start !== null) {
      silences.push({ start, end: value })
      start = null
    }
  }
  return silences
}

/** Silêncios de 0,3 s ou mais (abaixo de -35 dB) no áudio montado. */
export async function detectSilences(file: string): Promise<Silence[]> {
  const log = await runFfmpeg(['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-35dB:d=0.3', '-f', 'null', '-'])
  return parseSilences(log)
}
