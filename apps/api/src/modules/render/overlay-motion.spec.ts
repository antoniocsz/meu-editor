import { describe, expect, it } from 'vitest'
import { OVERLAY_ANIMATIONS, overlayMotionAt, overlayMotionExpr } from '@saas/contracts'

/** Avalia uma expressão do FFmpeg (só números, `t`, `clip`, `pow` e `min`) em JavaScript. */
function evalExpr(expr: string, t: number): number {
  expect(expr.replace(/clip|pow|min/g, '')).toMatch(/^[\d\s.+\-*/(),t]*$/)
  const clip = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
  const run = new Function('t', 'clip', 'pow', 'min', `return (${expr})`) as (...args: unknown[]) => number
  return run(t, clip, Math.pow, Math.min)
}

describe('animação dos destaques', () => {
  it.each(OVERLAY_ANIMATIONS)('player e FFmpeg seguem a mesma curva (%s)', (animation) => {
    for (const [start, end] of [
      [2, 5],
      [0, 0.4]
    ] as const) {
      const expr = overlayMotionExpr(animation, start, end)
      for (let t = start - 0.1; t <= end + 0.1; t += 0.01) {
        const state = overlayMotionAt(animation, start, end, t)
        expect(evalExpr(expr.alpha, t)).toBeCloseTo(state.alpha, 3)
        expect(evalExpr(expr.scale, t)).toBeCloseTo(state.scale, 3)
        expect(evalExpr(expr.offsetY, t)).toBeCloseTo(state.offsetY, 3)
      }
    }
  })

  it('entra suave, fica parado no meio e sai antes do fim', () => {
    const at = (animation: 'fade' | 'rise' | 'pop', t: number) => overlayMotionAt(animation, 2, 5, t)
    expect(at('fade', 2).alpha).toBe(0)
    expect(at('fade', 2.1).alpha).toBeGreaterThan(0.5) // ease-out: rápido no começo
    expect(at('rise', 2).offsetY).toBeCloseTo(0.04)
    expect(at('rise', 3.5)).toEqual({ alpha: 1, scale: 1, offsetY: 0 })
    expect(at('pop', 2).scale).toBeCloseTo(0.8)
    expect(Math.max(...[2.15, 2.2, 2.25].map((t) => at('pop', t).scale))).toBeGreaterThan(1) // passa e assenta
    expect(at('pop', 3.5).scale).toBeCloseTo(1)
    expect(at('fade', 4.9).alpha).toBeLessThan(1)
    expect(at('fade', 5).alpha).toBeCloseTo(0)
  })

  it('sem animação (dados antigos) fica sempre igual', () => {
    expect(overlayMotionAt(undefined, 2, 5, 2)).toEqual({ alpha: 1, scale: 1, offsetY: 0 })
  })
})
