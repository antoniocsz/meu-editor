import { describe, expect, it } from 'vitest'
import { detectBeats, SAMPLE_RATE } from './detect'

/** Batida sintética: um "kick" (seno grave com decaimento) mais ruído leve a cada período. */
function clickTrack(bpm: number, seconds: number, offset = 0.3, silenceAfter = Infinity) {
  const samples = new Float32Array(Math.round(seconds * SAMPLE_RATE))
  let seed = 7
  const noise = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed / 0x7fffffff - 0.5
  }
  for (let i = 0; i < samples.length; i++) samples[i] = noise() * 0.01
  const period = 60 / bpm
  const onsets: number[] = []
  for (let t = offset; t < Math.min(seconds, silenceAfter) - 0.2; t += period) {
    onsets.push(t)
    const start = Math.round(t * SAMPLE_RATE)
    for (let i = 0; i < 0.15 * SAMPLE_RATE && start + i < samples.length; i++) {
      const decay = Math.exp(-i / (0.03 * SAMPLE_RATE))
      samples[start + i]! += decay * (Math.sin((2 * Math.PI * 80 * i) / SAMPLE_RATE) + 0.5 * noise())
    }
  }
  return { samples, onsets }
}

describe('detectBeats', () => {
  it.each([90, 120, 128, 150])('acha %i BPM e as batidas no lugar', (bpm) => {
    const { samples, onsets } = clickTrack(bpm, 20)
    const result = detectBeats(samples)
    expect(Math.abs(result.bpm - bpm)).toBeLessThanOrEqual(2)
    // Cada batida detectada cai a menos de 30 ms de um ataque real.
    for (const beat of result.beats) {
      const nearest = Math.min(...onsets.map((onset) => Math.abs(onset - beat)))
      expect(nearest).toBeLessThan(0.03)
    }
    expect(result.beats.length).toBeGreaterThanOrEqual(onsets.length - 2)
  })

  it('não marca batidas no silêncio do fim', () => {
    const { samples } = clickTrack(120, 16, 0.3, 10)
    const result = detectBeats(samples)
    expect(Math.max(...result.beats)).toBeLessThan(10.2)
  })

  it('áudio curto demais não quebra', () => {
    expect(detectBeats(new Float32Array(1000))).toEqual({ bpm: 0, beats: [] })
  })
})
