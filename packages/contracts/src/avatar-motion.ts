import type { AvatarPosition } from './lipsync'

/**
 * Dinâmica entre os avatares que conversam: quem fala ganha destaque (tamanho cheio e cor viva) e
 * os outros recuam (menores e um pouco apagados); no começo de cada fala, um pulinho; enquanto fala,
 * um balanço leve. Como nos destaques (`overlay-motion.ts`), as curvas existem uma vez, como
 * expressões do FFmpeg em `t` (render, quadro a quadro), e o player faz as mesmas contas em
 * JavaScript; um teste confere que batem.
 *
 * Regras de motion: troca de foco suave (~0,25 s, smoothstep), recuo pequeno (90%), pulo curto
 * (0,35 s, 3,5% da altura do avatar) e nada linear.
 */
export const AVATAR_MOTION = {
  /** Tempo da troca de foco, antes do começo e depois do fim da fala. */
  rampSeconds: 0.25,
  /** Tamanho de quem está ouvindo, em relação ao de quem fala. */
  idleScale: 0.9,
  /** Quem ouve fica um pouco mais escuro e menos saturado. */
  idleBrightness: -0.06,
  idleSaturation: 0.8,
  /** Pulinho no começo da fala: duração e altura (fração da altura do avatar). */
  hopSeconds: 0.35,
  hopHeight: 0.035,
  /** Balanço de quem fala: altura (fração da altura do avatar) e ciclos por segundo. */
  swayHeight: 0.008,
  swayHz: 1.3,
  /** Falas seguidas do mesmo avatar com pausa menor que esta viram um trecho só. */
  mergeGapSeconds: 0.8
} as const

export interface TalkSpan {
  start: number
  end: number
}

/** Trechos em que o avatar fala: as falas dele em ordem, juntando as que vêm quase coladas. */
export function talkSpans(lines: ReadonlyArray<{ start: number; duration: number }>): TalkSpan[] {
  const out: TalkSpan[] = []
  for (const line of [...lines].filter((item) => item.duration > 0).sort((a, b) => a.start - b.start)) {
    const end = line.start + line.duration
    const last = out.at(-1)
    if (last && line.start - last.end < AVATAR_MOTION.mergeGapSeconds) last.end = Math.max(last.end, end)
    else out.push({ start: line.start, end })
  }
  return out
}

const num = (value: number) => String(Math.round(value * 10000) / 10000)

/** Junta termos com `max` aninhado (o `max` do FFmpeg recebe só dois). */
const maxOf = (terms: string[]) => terms.reduce((acc, term) => `max(${acc},${term})`)

export interface AvatarMotionExpr {
  /** Foco de 0 (ouvindo) a 1 (falando), já suavizado. */
  focus: string
  /** Pulinho de 0 a 1 no começo de cada fala. */
  hop: string
}

/**
 * Expressões em `t` para um avatar com estes trechos de fala. `focus` usa o registrador `reg` do
 * FFmpeg (`st`/`ld`) para suavizar sem repetir a conta; cada expressão é independente.
 */
export function avatarMotionExpr(spans: TalkSpan[], reg = 0): AvatarMotionExpr {
  if (spans.length === 0) return { focus: '0', hop: '0' }
  const ramp = num(AVATAR_MOTION.rampSeconds)
  const raw = maxOf(
    spans.map((span) => `clip(min((t-${num(span.start)}+${ramp})/${ramp},(${num(span.end)}+${ramp}-t)/${ramp}),0,1)`)
  )
  const hop = maxOf(spans.map((span) => `sin(PI*clip((t-${num(span.start)})/${num(AVATAR_MOTION.hopSeconds)},0,1))`))
  return { focus: `(st(${reg},${raw})*0+ld(${reg})*ld(${reg})*(3-2*ld(${reg})))`, hop: `(${hop})` }
}

export interface AvatarMotionState {
  focus: number
  hop: number
  /** Fator de tamanho sobre a caixa cheia. */
  scale: number
  /** Quanto sobe, em fração da altura do avatar (pulo + balanço). */
  lift: number
  /** Ajuste de brilho (somado) e saturação (multiplica), para quem ouve. */
  brightness: number
  saturation: number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** Estado do avatar no tempo `t`, para o player: as mesmas contas de `avatarMotionExpr`. */
export function avatarMotionAt(spans: TalkSpan[], t: number): AvatarMotionState {
  const ramp = AVATAR_MOTION.rampSeconds
  const raw = spans.reduce(
    (best, span) => Math.max(best, clamp01(Math.min((t - span.start + ramp) / ramp, (span.end + ramp - t) / ramp))),
    0
  )
  const focus = raw * raw * (3 - 2 * raw)
  const hop = spans.reduce(
    (best, span) => Math.max(best, Math.sin(Math.PI * clamp01((t - span.start) / AVATAR_MOTION.hopSeconds))),
    0
  )
  return {
    focus,
    hop,
    scale: scaleAt(focus),
    lift: liftAt(focus, hop, t),
    brightness: AVATAR_MOTION.idleBrightness * (1 - focus),
    saturation: 1 - (1 - AVATAR_MOTION.idleSaturation) * (1 - focus)
  }
}

const scaleAt = (focus: number) => AVATAR_MOTION.idleScale + (1 - AVATAR_MOTION.idleScale) * focus
const liftAt = (focus: number, hop: number, t: number) =>
  AVATAR_MOTION.hopHeight * hop +
  AVATAR_MOTION.swayHeight * focus * (0.5 - 0.5 * Math.cos(2 * Math.PI * AVATAR_MOTION.swayHz * t))

/** As mesmas contas de tamanho, subida e cor, como expressões do FFmpeg a partir do foco e do pulo. */
export function avatarMotionFilters(expr: AvatarMotionExpr) {
  const { idleScale, hopHeight, swayHeight, swayHz, idleBrightness, idleSaturation } = AVATAR_MOTION
  return {
    scale: `(${num(idleScale)}+${num(1 - idleScale)}*${expr.focus})`,
    lift: `(${num(hopHeight)}*${expr.hop}+${num(swayHeight)}*${expr.focus}*(0.5-0.5*cos(2*PI*${num(swayHz)}*t)))`,
    brightness: `(${num(idleBrightness)}*(1-${expr.focus}))`,
    saturation: `(1-${num(1 - idleSaturation)}*(1-${expr.focus}))`
  }
}

/**
 * Distância da legenda até a base do quadro, em pixels: a de sempre (`base`) ou, com avatar
 * embaixo, logo acima da cabeça mais alta (contando o pulinho), para não cobrir o rosto.
 */
export function captionBottom(
  frameHeight: number,
  avatars: ReadonlyArray<{ position: AvatarPosition; box: { y: number; height: number } }>,
  base: number
): number {
  const gap = Math.round(frameHeight * 0.015)
  return avatars.reduce((bottom, avatar) => {
    if (avatar.position === 'center') return bottom
    const top = avatar.box.y - avatar.box.height * AVATAR_MOTION.hopHeight
    return Math.max(bottom, Math.round(frameHeight - top + gap))
  }, base)
}
