import type { MouthCue, MouthShape } from '@saas/contracts'

/** Quadros por segundo da boca pelo volume: o ritmo de desenho animado ("on twos" a 24 fps). */
export const VOLUME_FPS = 12

/**
 * Boca pelo volume, sem reconhecer fonemas: o volume de cada quadro (relativo ao trecho mais alto
 * da fala) escolhe entre repouso, entreaberta, aberta e bem aberta. Funciona com qualquer
 * idioma e sem baixar nada; o Rhubarb dá bocas mais fiéis.
 */
export function cuesFromVolume(samples: Float32Array, sampleRate: number): MouthCue[] {
  const window = Math.max(1, Math.round(sampleRate / VOLUME_FPS))
  const levels: number[] = []
  for (let offset = 0; offset < samples.length; offset += window) {
    const end = Math.min(samples.length, offset + window)
    let sum = 0
    for (let i = offset; i < end; i++) sum += samples[i]! * samples[i]!
    levels.push(Math.sqrt(sum / Math.max(1, end - offset)))
  }
  if (levels.length === 0) return []
  // Referência robusta: o percentil 90 (um estalo isolado não vira o "máximo").
  const sorted = [...levels].sort((a, b) => a - b)
  const reference = sorted[Math.floor(sorted.length * 0.9)] ?? 0
  const step = 1 / VOLUME_FPS
  const cues: MouthCue[] = []
  levels.forEach((level, index) => {
    const ratio = reference > 1e-4 ? level / reference : 0
    const shape: MouthShape = ratio < 0.15 ? 'X' : ratio < 0.4 ? 'B' : ratio < 0.75 ? 'C' : 'D'
    const start = Number((index * step).toFixed(3))
    const end = Number(Math.min((index + 1) * step, samples.length / sampleRate).toFixed(3))
    const last = cues.at(-1)
    if (last && last.shape === shape) last.end = end
    else cues.push({ start, end, shape })
  })
  return cues
}
