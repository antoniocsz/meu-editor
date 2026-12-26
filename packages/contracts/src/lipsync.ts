import { Type, type Static } from '@sinclair/typebox'

/**
 * Formatos de boca do Rhubarb Lip Sync (padrão de animação 2D, de Preston Blair):
 * A fechada (P, B, M), B entreaberta (K, S, T…), C aberta (É, Ê), D bem aberta (A),
 * E arredondada (Ó), F bico (U, O, W), G dentes no lábio (F, V), H língua (L) e X em repouso.
 */
export const MOUTH_SHAPES = ['X', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const
export type MouthShape = (typeof MOUTH_SHAPES)[number]

export const MOUTH_LABELS: Record<MouthShape, string> = {
  X: 'Repouso',
  A: 'Fechada (P, B, M)',
  B: 'Entreaberta (S, T, K)',
  C: 'Aberta (É, Ê)',
  D: 'Bem aberta (A)',
  E: 'Arredondada (Ó)',
  F: 'Bico (U, O)',
  G: 'Dentes no lábio (F, V)',
  H: 'Língua (L)'
}

/** As bocas de que o avatar precisa para falar; as outras caem num formato parecido. */
export const REQUIRED_MOUTHS: readonly MouthShape[] = ['A', 'B', 'C', 'D', 'E', 'F']

/** Sem a imagem do formato, usa a do próximo da cadeia (como recomenda o Rhubarb). */
const MOUTH_FALLBACK: Partial<Record<MouthShape, MouthShape>> = { X: 'A', G: 'B', H: 'C', E: 'C', F: 'B', D: 'C', C: 'B', B: 'A' }

/** Imagem (asset) que representa o formato de boca, seguindo as substituições. */
export function mouthAsset(mouths: Partial<Record<MouthShape, string>>, shape: MouthShape): string | null {
  let current: MouthShape | undefined = shape
  for (let guard = 0; current && guard < MOUTH_SHAPES.length; guard++) {
    const asset = mouths[current]
    if (asset) return asset
    current = MOUTH_FALLBACK[current]
  }
  return null
}

export interface MouthCue {
  start: number
  end: number
  shape: MouthShape
}

/** Bocas de um áudio: pelo Rhubarb (fonemas) ou, sem ele, pelo volume da voz. */
export interface LipSyncResult {
  assetId: string
  source: 'rhubarb' | 'volume'
  cues: MouthCue[]
}

export interface LipSyncEngineStatus {
  state: 'missing' | 'downloading' | 'ready' | 'error' | 'unsupported'
  progress?: number
  downloadBytes: number
  message?: string
}

/** Formato da boca no tempo `time` (segundos desde o início do áudio); fora das marcas, repouso. */
export function shapeAt(cues: MouthCue[], time: number): MouthShape {
  let low = 0
  let high = cues.length - 1
  while (low <= high) {
    const mid = (low + high) >> 1
    const cue = cues[mid]!
    if (time < cue.start) high = mid - 1
    else if (time >= cue.end) low = mid + 1
    else return cue.shape
  }
  return 'X'
}

export const AVATAR_POSITIONS = ['bottom-left', 'bottom-right', 'bottom', 'center'] as const
export type AvatarPosition = (typeof AVATAR_POSITIONS)[number]

export const AvatarDisplaySchema = Type.Object(
  {
    show: Type.Boolean(),
    position: Type.Union(AVATAR_POSITIONS.map((position) => Type.Literal(position))),
    /** Largura do avatar em fração da largura do vídeo. */
    size: Type.Number({ minimum: 0.15, maximum: 0.9 }),
    /** Espelha a imagem: o avatar desenhado olhando para um lado passa a olhar para o outro. */
    mirror: Type.Optional(Type.Boolean())
  },
  { additionalProperties: false }
)
export type AvatarDisplay = Static<typeof AvatarDisplaySchema>

export const DEFAULT_AVATAR_DISPLAY: AvatarDisplay = { show: true, position: 'bottom-right', size: 0.4 }

/** Margem do avatar até a borda, em fração da largura do vídeo. */
export const AVATAR_MARGIN = 0.04

/**
 * Caixa do avatar no quadro, em pixels: largura pela fração, altura pela proporção da imagem.
 * Usada igual no player e no render.
 */
export function avatarBox(
  display: AvatarDisplay,
  frame: { width: number; height: number },
  image: { width: number; height: number }
) {
  // Tamanhos pares: o H.264 em yuv420p não aceita dimensão ímpar.
  const rawWidth = Math.round(frame.width * display.size)
  const rawHeight = Math.round((rawWidth * image.height) / Math.max(1, image.width))
  const width = rawWidth - (rawWidth % 2)
  const height = rawHeight - (rawHeight % 2)
  const margin = Math.round(frame.width * AVATAR_MARGIN)
  // Nas posições de baixo o avatar encosta na borda inferior; a margem fica só nas laterais.
  const bottom = frame.height - height
  const x =
    display.position === 'bottom-left'
      ? margin
      : display.position === 'bottom-right'
        ? frame.width - width - margin
        : Math.round((frame.width - width) / 2)
  const y = display.position === 'center' ? Math.round((frame.height - height) / 2) : bottom
  return { x, y, width, height }
}

export interface TimedCues {
  start: number
  duration: number
  cues: MouthCue[]
}

/**
 * Linha do tempo da boca no vídeo inteiro: repouso fora das falas e as marcas de cada fala no
 * tempo dela. Trechos contíguos com o mesmo formato são unidos; nada passa de `total`.
 */
export function mouthTimeline(lines: TimedCues[], total: number): MouthCue[] {
  const out: MouthCue[] = []
  const push = (start: number, end: number, shape: MouthShape) => {
    const from = Math.max(0, Math.min(total, start))
    const to = Math.max(0, Math.min(total, end))
    if (to - from < 1e-6) return
    const last = out.at(-1)
    if (last && last.shape === shape && Math.abs(last.end - from) < 1e-6) last.end = to
    else out.push({ start: from, end: to, shape })
  }
  let cursor = 0
  for (const line of [...lines].sort((a, b) => a.start - b.start)) {
    const lineStart = Math.max(line.start, cursor)
    push(cursor, lineStart, 'X')
    const lineEnd = line.start + line.duration
    let at = lineStart
    for (const cue of line.cues) {
      const start = Math.max(at, line.start + cue.start)
      const end = Math.min(lineEnd, line.start + cue.end)
      if (end <= start) continue
      push(at, start, 'X')
      push(start, end, cue.shape)
      at = end
    }
    push(at, lineEnd, 'X')
    cursor = Math.max(cursor, lineEnd)
  }
  push(cursor, total, 'X')
  return out
}

/** Duração de uma piscada, em segundos (uns 4 quadros a 30 fps). */
export const BLINK_SECONDS = 0.15
/** Primeira piscada e intervalos entre as seguintes, em ciclo: variados para não parecer metrônomo. */
const BLINK_FIRST = 1.6
const BLINK_GAPS = [3.4, 4.6, 2.8, 5.2, 3.8, 4.2] as const
/** Quanto a piscada pode andar para cair numa pausa da fala (boca em repouso). */
const BLINK_SHIFT = 1.2
/** Distância mínima entre duas piscadas. */
const BLINK_MIN_GAP = 1.5
/** Atraso da primeira piscada de cada avatar seguinte do elenco. */
const BLINK_PHASE_SECONDS = 1.3

export interface TimeSpan {
  start: number
  end: number
}

/**
 * Piscadas do avatar no vídeo: uma a cada 3 a 5 segundos, sempre nos mesmos instantes (player e
 * render iguais). Cada uma vai para a pausa da fala mais próxima, se houver uma perto; senão pisca
 * falando mesmo, como gente. `phase` (a posição do avatar no elenco) desencontra as piscadas de
 * avatares diferentes no mesmo vídeo.
 */
export function blinkTimeline(mouths: MouthCue[], total: number, phase = 0): TimeSpan[] {
  const rests = mouths.filter((cue) => cue.shape === 'X' && cue.end - cue.start >= BLINK_SECONDS)
  const out: TimeSpan[] = []
  let planned = BLINK_FIRST + phase * BLINK_PHASE_SECONDS
  for (let index = phase; planned + BLINK_SECONDS <= total; index++) {
    let start = planned
    let best = Number.POSITIVE_INFINITY
    for (const rest of rests) {
      const candidate = Math.min(Math.max(planned, rest.start), rest.end - BLINK_SECONDS)
      const distance = Math.abs(candidate - planned)
      if (distance <= BLINK_SHIFT && distance < best) {
        best = distance
        start = candidate
      }
    }
    const previous = out.at(-1)
    if (start >= 0 && start + BLINK_SECONDS <= total && (!previous || start - previous.start >= BLINK_MIN_GAP)) {
      out.push({ start, end: start + BLINK_SECONDS })
    }
    planned += BLINK_GAPS[index % BLINK_GAPS.length]!
  }
  return out
}

/** Se o avatar está de olhos fechados no tempo `time`. */
export function blinkingAt(blinks: TimeSpan[], time: number): boolean {
  return blinks.some((blink) => time >= blink.start && time < blink.end)
}

/** Imagem do rosto em cada trecho: um formato de boca ou os olhos fechados. */
export type FaceShape = MouthShape | 'blink'
export interface FaceCue {
  start: number
  end: number
  shape: FaceShape
}

/** Junta as piscadas à linha do tempo da boca: durante a piscada, entra a imagem de olhos fechados. */
export function withBlinks(mouths: MouthCue[], blinks: TimeSpan[]): FaceCue[] {
  const out: FaceCue[] = []
  const push = (start: number, end: number, shape: FaceShape) => {
    if (end - start < 1e-6) return
    const last = out.at(-1)
    if (last && last.shape === shape && Math.abs(last.end - start) < 1e-6) last.end = end
    else out.push({ start, end, shape })
  }
  for (const cue of mouths) {
    let at = cue.start
    for (const blink of blinks) {
      if (blink.end <= at || blink.start >= cue.end) continue
      push(at, Math.max(at, blink.start), cue.shape)
      at = Math.min(cue.end, blink.end)
      push(Math.max(cue.start, blink.start), at, 'blink')
    }
    push(at, cue.end, cue.shape)
  }
  return out
}
