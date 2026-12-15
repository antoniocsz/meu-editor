import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { runFfmpeg } from '../transcription/audio'

/** WAV PCM 16 bits, mono, 44,1 kHz: o formato que os serviços e motores de clonagem aceitam. */
export const VOICE_SAMPLE_RATE = 44100

export interface ConvertedVoice {
  wav: Buffer
  /** Volume médio em dB (`volumedetect`); `null` quando o FFmpeg não informa. */
  meanDb: number | null
}

/** Lê o `mean_volume` do log do `volumedetect`; `-inf` (silêncio absoluto) vira -100 dB. */
export function parseMeanVolume(log: string): number | null {
  const match = log.match(/mean_volume:\s*(-?inf|-?[\d.]+)\s*dB/)
  const value = match?.[1]
  if (!value) return null
  return value.endsWith('inf') ? -100 : Number(value)
}

/**
 * Converte a gravação (webm/opus do navegador, mp3, m4a, vídeo...) para WAV mono e mede o volume
 * no mesmo passe. Só o áudio é usado (`-vn`); arquivo sem áudio faz o FFmpeg falhar.
 */
export async function convertVoice(input: Buffer): Promise<ConvertedVoice> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-'))
  const source = path.join(dir, `${randomUUID()}.in`)
  const output = path.join(dir, 'voz.wav')
  try {
    fs.writeFileSync(source, input)
    const log = await runFfmpeg([
      '-y',
      '-hide_banner',
      '-nostats',
      '-i',
      source,
      '-vn',
      '-af',
      'volumedetect',
      '-ac',
      '1',
      '-ar',
      String(VOICE_SAMPLE_RATE),
      '-c:a',
      'pcm_s16le',
      '-map_metadata',
      '-1',
      output
    ])
    if (!fs.existsSync(output)) throw new Error('FFmpeg não gerou o áudio')
    return { wav: fs.readFileSync(output), meanDb: parseMeanVolume(log) }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
