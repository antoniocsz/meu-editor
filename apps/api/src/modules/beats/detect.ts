/**
 * Detecção de batidas sem dependências: envelope de ataques por fluxo espectral, andamento por
 * autocorrelação e batidas por programação dinâmica (Ellis, "Beat Tracking by Dynamic
 * Programming", 2007 — a mesma ideia do `librosa.beat.beat_track`).
 */

export const SAMPLE_RATE = 22050
const WINDOW = 1024
const HOP = 512
/** Segundos por quadro do envelope. */
export const FRAME_SECONDS = HOP / SAMPLE_RATE

/** FFT complexa radix-2 in-place (tamanho potência de 2). */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j]!, re[i]!]
      ;[im[i], im[j]] = [im[j]!, im[i]!]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const step = (-2 * Math.PI) / size
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const angle = step * k
        const wr = Math.cos(angle)
        const wi = Math.sin(angle)
        const a = start + k
        const b = a + half
        const tr = wr * re[b]! - wi * im[b]!
        const ti = wr * im[b]! + wi * re[b]!
        re[b] = re[a]! - tr
        im[b] = im[a]! - ti
        re[a] = re[a]! + tr
        im[a] = im[a]! + ti
      }
    }
  }
}

/**
 * Envelope de ataques: soma das subidas do espectro (log) de um quadro para o seguinte, sem a
 * média local e normalizado. Cada valor corresponde ao centro do quadro.
 */
export function onsetEnvelope(samples: Float32Array): Float64Array {
  const frames = Math.max(0, Math.floor((samples.length - WINDOW) / HOP) + 1)
  const bins = WINDOW / 2
  const maxBin = Math.floor((8000 / SAMPLE_RATE) * WINDOW)
  const hann = new Float64Array(WINDOW).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW))
  const flux = new Float64Array(frames)
  let previous = new Float64Array(bins)
  const re = new Float64Array(WINDOW)
  const im = new Float64Array(WINDOW)

  for (let frame = 0; frame < frames; frame++) {
    const offset = frame * HOP
    for (let i = 0; i < WINDOW; i++) {
      re[i] = (samples[offset + i] ?? 0) * hann[i]!
      im[i] = 0
    }
    fft(re, im)
    const current = new Float64Array(bins)
    let sum = 0
    for (let k = 1; k < maxBin; k++) {
      current[k] = Math.log1p(100 * Math.hypot(re[k]!, im[k]!))
      if (frame > 0) sum += Math.max(0, current[k]! - previous[k]!)
    }
    flux[frame] = sum
    previous = current
  }

  // Tira a média local (~0,5 s) e normaliza pelo desvio padrão: ataques viram picos positivos.
  const radius = Math.round(0.25 / FRAME_SECONDS)
  const envelope = new Float64Array(frames)
  let windowSum = 0
  let left = 0
  let right = -1
  for (let i = 0; i < frames; i++) {
    while (right < Math.min(frames - 1, i + radius)) windowSum += flux[++right]!
    while (left < i - radius) windowSum -= flux[left++]!
    envelope[i] = Math.max(0, flux[i]! - windowSum / (right - left + 1))
  }
  const mean = envelope.reduce((a, b) => a + b, 0) / Math.max(1, frames)
  const std = Math.sqrt(envelope.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, frames)) || 1
  return envelope.map((value) => value / std)
}

/** Andamento por autocorrelação do envelope, com preferência suave por ~120 BPM. */
export function estimateTempo(envelope: Float64Array, minBpm = 60, maxBpm = 200): number {
  const toLag = (bpm: number) => 60 / bpm / FRAME_SECONDS
  const minLag = Math.floor(toLag(maxBpm))
  const maxLag = Math.ceil(toLag(minBpm))
  const scores: number[] = []
  let bestLag = minLag
  let best = -Infinity
  for (let lag = minLag; lag <= maxLag; lag++) {
    let acf = 0
    for (let i = lag; i < envelope.length; i++) acf += envelope[i]! * envelope[i - lag]!
    acf /= Math.max(1, envelope.length - lag)
    const bpm = 60 / (lag * FRAME_SECONDS)
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 1.0) ** 2)
    const score = acf * prior
    scores[lag] = score
    if (score > best) {
      best = score
      bestLag = lag
    }
  }
  // Interpolação parabólica para sair da grade de quadros.
  const a = scores[bestLag - 1]
  const c = scores[bestLag + 1]
  let lag = bestLag
  if (a !== undefined && c !== undefined) {
    const denominator = a - 2 * best + c
    if (denominator !== 0) lag += (0.5 * (a - c)) / denominator
  }
  return 60 / (lag * FRAME_SECONDS)
}

/** Batidas (em quadros) por programação dinâmica: cada batida soma o ataque e um bom intervalo. */
export function trackBeats(envelope: Float64Array, bpm: number, tightness = 100): number[] {
  const n = envelope.length
  if (n === 0) return []
  const period = 60 / bpm / FRAME_SECONDS
  const score = new Float64Array(n)
  const backlink = new Int32Array(n).fill(-1)
  for (let i = 0; i < n; i++) {
    let bestPrev = -1
    let bestScore = -Infinity
    const from = Math.max(0, Math.round(i - 2 * period))
    const to = Math.min(i - 1, Math.round(i - period / 2))
    for (let j = from; j <= to; j++) {
      const penalty = tightness * Math.log((i - j) / period) ** 2
      const candidate = score[j]! - penalty
      if (candidate > bestScore) {
        bestScore = candidate
        bestPrev = j
      }
    }
    score[i] = envelope[i]! + (bestPrev >= 0 ? Math.max(0, bestScore) : 0)
    backlink[i] = bestPrev >= 0 && bestScore > 0 ? bestPrev : -1
  }
  // A última batida é o melhor ponto do último período.
  let last = Math.max(0, n - Math.ceil(period))
  for (let i = last; i < n; i++) if (score[i]! > score[last]!) last = i
  const beats: number[] = []
  for (let i = last; i >= 0; i = backlink[i]!) beats.unshift(i)

  // Tira batidas das pontas onde não há som (introdução/fim em silêncio).
  const strength = beats.map((frame) => Math.max(...envelope.slice(Math.max(0, frame - 2), frame + 3)))
  const threshold = 0.5 * Math.sqrt(strength.reduce((sum, value) => sum + value * value, 0) / Math.max(1, strength.length))
  let first = 0
  let end = beats.length - 1
  while (first <= end && strength[first]! < threshold) first++
  while (end >= first && strength[end]! < threshold) end--
  return beats.slice(first, end + 1)
}

export interface Beats {
  bpm: number
  beats: number[]
}

/** Batidas de um áudio mono a 22 050 Hz. Tempos no centro do quadro do ataque. */
export function detectBeats(samples: Float32Array): Beats {
  const envelope = onsetEnvelope(samples)
  if (envelope.length < 8) return { bpm: 0, beats: [] }
  const bpm = estimateTempo(envelope)
  const center = WINDOW / 2 / SAMPLE_RATE
  const beats = trackBeats(envelope, bpm).map((frame) => Math.round((frame * FRAME_SECONDS + center - FRAME_SECONDS / 2) * 1000) / 1000)
  return { bpm: Math.round(bpm * 10) / 10, beats }
}
