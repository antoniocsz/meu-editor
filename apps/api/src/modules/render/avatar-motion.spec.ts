import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  AVATAR_MOTION,
  avatarMotionAt,
  avatarMotionExpr,
  avatarMotionFilters,
  captionBottom,
  talkSpans,
  type VideoProject
} from '@saas/contracts'
import { buildFilter } from './renderer'

/** Avalia uma expressão do FFmpeg (números, `t`, `PI`, `clip`, `min`, `max`, `sin`, `cos`, `st`, `ld`). */
function evalExpr(expr: string, t: number): number {
  expect(expr.replace(/clip|min|max|sin|cos|st|ld|PI/g, '')).toMatch(/^[\d\s.+\-*/(),t]*$/)
  const memory: number[] = []
  const run = new Function('t', 'clip', 'min', 'max', 'sin', 'cos', 'st', 'ld', 'PI', `return (${expr})`) as (
    ...args: unknown[]
  ) => number
  return run(
    t,
    (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value)),
    Math.min,
    Math.max,
    Math.sin,
    Math.cos,
    (index: number, value: number) => (memory[index] = value),
    (index: number) => memory[index] ?? 0,
    Math.PI
  )
}

describe('dinâmica entre os avatares', () => {
  const spans = talkSpans([
    { start: 1, duration: 2 },
    { start: 3.4, duration: 1 }, // pausa de 0,4 s: mesmo trecho
    { start: 7, duration: 1.5 }
  ])

  it('junta falas quase coladas do mesmo avatar', () => {
    expect(spans).toEqual([
      { start: 1, end: 4.4 },
      { start: 7, end: 8.5 }
    ])
  })

  it('player e FFmpeg seguem a mesma curva', () => {
    const expr = avatarMotionExpr(spans)
    const filters = avatarMotionFilters(expr)
    for (let t = 0; t <= 10; t += 0.01) {
      const state = avatarMotionAt(spans, t)
      expect(evalExpr(expr.focus, t)).toBeCloseTo(state.focus, 4)
      expect(evalExpr(expr.hop, t)).toBeCloseTo(state.hop, 4)
      expect(evalExpr(filters.scale, t)).toBeCloseTo(state.scale, 4)
      expect(evalExpr(filters.lift, t)).toBeCloseTo(state.lift, 4)
      expect(evalExpr(filters.brightness, t)).toBeCloseTo(state.brightness, 4)
      expect(evalExpr(filters.saturation, t)).toBeCloseTo(state.saturation, 4)
    }
  })

  it('quem fala fica inteiro e vivo; quem ouve recua, sem troca seca', () => {
    const talking = avatarMotionAt(spans, 2)
    expect(talking.focus).toBe(1)
    expect(talking.scale).toBe(1)
    expect(talking.brightness).toBeCloseTo(0)
    const listening = avatarMotionAt(spans, 5.5)
    expect(listening.focus).toBe(0)
    expect(listening.scale).toBeCloseTo(AVATAR_MOTION.idleScale)
    expect(listening.lift).toBeCloseTo(0)
    expect(listening.saturation).toBeCloseTo(AVATAR_MOTION.idleSaturation)
    // A troca começa antes da fala e é suave (smoothstep): no meio da rampa, metade.
    expect(avatarMotionAt(spans, 1 - AVATAR_MOTION.rampSeconds / 2).focus).toBeCloseTo(0.5)
    expect(avatarMotionAt(spans, 0.8).focus).toBeGreaterThan(0)
    // Pulinho só no começo do trecho, não na fala colada.
    expect(avatarMotionAt(spans, 1 + AVATAR_MOTION.hopSeconds / 2).hop).toBeCloseTo(1)
    expect(avatarMotionAt(spans, 3.4 + AVATAR_MOTION.hopSeconds / 2).hop).toBeCloseTo(0)
  })

  it('a legenda sobe acima da cabeça do avatar de baixo', () => {
    const frame = 1920
    const bottomAvatar = { position: 'bottom-left' as const, box: { y: 1300, height: 620 } }
    expect(captionBottom(frame, [], 230)).toBe(230)
    expect(captionBottom(frame, [{ ...bottomAvatar, position: 'center' }], 230)).toBe(230)
    const lifted = captionBottom(frame, [bottomAvatar], 230)
    expect(lifted).toBeGreaterThan(frame - 1300 + 620 * AVATAR_MOTION.hopHeight)
  })
})

describe('filtro com a dinâmica', () => {
  const exportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-motion-'))
  const project: VideoProject = {
    contentId: 'c',
    clips: [{ id: 'c1', assetId: 'a1', name: 'Fundo', trimStart: 0, trimEnd: 4, volume: 1 }],
    captions: [{ id: 'cap', text: 'Oi', start: 0, end: 1 }],
    overlays: [],
    captionStyle: { preset: 'box', color: '#F5B23D' },
    audioAssetId: null,
    audioVolume: 1,
    narration: { avatarId: null, volume: 1, lines: [] },
    width: 1080,
    height: 1920,
    updatedAt: ''
  }
  const box = { x: 40, y: 1300, width: 600, height: 620, position: 'bottom-left' as const }

  it('sem dinâmica, o avatar fica parado como antes', () => {
    const plan = buildFilter(project, 1080, 1920, exportDir, 'j1', [], [{ inputIndex: 1, ...box }])
    expect(plan.filter).toContain('[base][avt0]overlay=40:1300:')
    expect(plan.filter).not.toContain('eval=frame')
    expect(plan.filter).not.toContain('hflip')
  })

  it('espelha, muda o tamanho, traz quem fala para a frente e sobe a legenda', () => {
    const spans = [{ start: 1, end: 2 }]
    const plan = buildFilter(project, 1080, 1920, exportDir, 'j2', [], [{ inputIndex: 1, ...box, mirror: true, spans }])
    expect(plan.filter).toContain('hflip')
    expect(plan.filter).toContain("scale=w='trunc(600*")
    expect(plan.filter).toMatch(/\[avf0\]overlay=.*enable='gt\(/)
    // A legenda em caixa deixa de ficar a 80 px da base: vai para cima da cabeça.
    expect(plan.filter).not.toContain('y=h-th-80:')
    expect(plan.filter).toMatch(/y=h-th-(\d+):/)
    const bottom = Number(/y=h-th-(\d+):/.exec(plan.filter)![1])
    expect(bottom).toBeGreaterThan(1920 - 1300)
  })
})
