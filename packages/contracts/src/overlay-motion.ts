/**
 * Animação de entrada e saída dos destaques. As curvas existem uma vez só, como expressões no
 * formato do FFmpeg (`clip`, `pow`, `min`): o render as usa no `drawtext` quadro a quadro e o
 * player as avalia em JavaScript. Assim a prévia e o MP4 se movem igual.
 *
 * Regras de motion: entrada com ease-out (~300 ms), saída mais curta com ease-in (~200 ms),
 * deslocamento pequeno, escala a partir de 80% (nunca do zero) e nada linear.
 */

export const OVERLAY_ANIMATIONS = ['none', 'fade', 'rise', 'pop'] as const

export type OverlayAnimation = (typeof OVERLAY_ANIMATIONS)[number]

export const DEFAULT_OVERLAY_ANIMATION: OverlayAnimation = 'none'
/** Destaques novos já entram com movimento. */
export const NEW_OVERLAY_ANIMATION: OverlayAnimation = 'rise'

export const OVERLAY_MOTION = {
  enterSeconds: 0.3,
  exitSeconds: 0.2,
  /** Subir: começa 4% da altura do quadro abaixo do lugar. */
  riseDistance: 0.04,
  /** Pop: começa em 80% do tamanho. */
  popFrom: 0.8,
  /** Pop: encolhe 5% ao sair. */
  popExitShrink: 0.05
} as const

/**
 * Geometria do destaque, em frações do quadro (iguais no player e no MP4): tamanho da letra pelo
 * lado menor, margem de topo/base pela altura e respiro da caixa pelo tamanho da letra.
 */
export const OVERLAY_LAYOUT = {
  fontSize: 0.052,
  edgeMargin: 0.0417,
  boxPadding: 0.21
} as const

export interface OverlayMotionExpr {
  /** Opacidade, de 0 a 1. */
  alpha: string
  /** Fator de escala sobre o tamanho normal. */
  scale: string
  /** Deslocamento vertical em frações da altura (positivo = para baixo). */
  offsetY: string
}

const num = (value: number) => String(Math.round(value * 10000) / 10000)

/** Tempos de entrada e saída cabem em destaques curtos: no máximo 40% e 30% da duração. */
function phases(start: number, end: number) {
  const duration = Math.max(0.01, end - start)
  return {
    enter: Math.max(0.01, Math.min(OVERLAY_MOTION.enterSeconds, duration * 0.4)),
    exit: Math.max(0.01, Math.min(OVERLAY_MOTION.exitSeconds, duration * 0.3))
  }
}

/** Expressões em `t` (segundos do vídeo) para um destaque de `start` a `end`. */
export function overlayMotionExpr(animation: OverlayAnimation, start: number, end: number): OverlayMotionExpr {
  if (animation === 'none') return { alpha: '1', scale: '1', offsetY: '0' }
  const { enter, exit } = phases(start, end)
  const p = `clip((t-${num(start)})/${num(enter)},0,1)`
  const q = `clip((t-${num(end - exit)})/${num(exit)},0,1)`
  const easeOut = `(1-pow(1-${p},3))`
  const exitFade = `(1-pow(${q},3))`

  if (animation === 'pop') {
    // back-out: passa um pouco de 100% e assenta.
    const back = `(1+2.70158*pow(${p}-1,3)+1.70158*pow(${p}-1,2))`
    const from = OVERLAY_MOTION.popFrom
    return {
      alpha: `min(1,6*${p})*${exitFade}`,
      scale: `(${num(from)}+${num(1 - from)}*${back})*(1-${num(OVERLAY_MOTION.popExitShrink)}*pow(${q},3))`,
      offsetY: '0'
    }
  }
  return {
    alpha: `${easeOut}*${exitFade}`,
    scale: '1',
    offsetY: animation === 'rise' ? `${num(OVERLAY_MOTION.riseDistance)}*(1-${easeOut})` : '0'
  }
}

export interface OverlayMotionState {
  alpha: number
  scale: number
  offsetY: number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/**
 * Estado do destaque no tempo `t`, para o player: as mesmas contas de `overlayMotionExpr`, em
 * JavaScript (um teste confere que as duas batem).
 */
export function overlayMotionAt(
  animation: OverlayAnimation | undefined,
  start: number,
  end: number,
  t: number
): OverlayMotionState {
  const kind = animation ?? DEFAULT_OVERLAY_ANIMATION
  if (kind === 'none') return { alpha: 1, scale: 1, offsetY: 0 }
  const { enter, exit } = phases(start, end)
  const p = clamp01((t - start) / enter)
  const q = clamp01((t - (end - exit)) / exit)
  const easeOut = 1 - (1 - p) ** 3
  const exitFade = 1 - q ** 3
  if (kind === 'pop') {
    const back = 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2
    const from = OVERLAY_MOTION.popFrom
    return {
      alpha: Math.min(1, 6 * p) * exitFade,
      scale: (from + (1 - from) * back) * (1 - OVERLAY_MOTION.popExitShrink * q ** 3),
      offsetY: 0
    }
  }
  return {
    alpha: easeOut * exitFade,
    scale: 1,
    offsetY: kind === 'rise' ? OVERLAY_MOTION.riseDistance * (1 - easeOut) : 0
  }
}
