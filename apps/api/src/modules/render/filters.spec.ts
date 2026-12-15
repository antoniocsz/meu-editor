import { afterAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { VideoProject } from '@saas/contracts'
import { buildFilter, removeTemporaryFiles } from './renderer'

const exportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'filter-test-'))

const project = (patch: Partial<VideoProject> = {}): VideoProject => ({
  contentId: 'content',
  clips: [
    { id: 'c1', assetId: 'a1', name: 'Primeiro', trimStart: 0, trimEnd: 2, volume: 0.5 },
    { id: 'c2', assetId: 'a2', name: 'Segundo', trimStart: 1, trimEnd: 3, volume: 1 }
  ],
  captions: [{ id: 'cap', text: 'Olá', start: 0, end: 1 }],
  overlays: [],
  captionStyle: { preset: 'box', color: '#F5B23D' },
  audioAssetId: null,
  audioVolume: 1,
  narration: { avatarId: null, volume: 1, lines: [] },
  width: 1080,
  height: 1920,
  updatedAt: '',
  ...patch
})

afterAll(() => {
  fs.rmSync(exportDir, { recursive: true, force: true })
})

describe('buildFilter', () => {
  it('coloca cada fala no seu tempo, depois da trilha, e completa o áudio até o fim do vídeo', () => {
    const plan = buildFilter(
      project({
        audioAssetId: 'music',
        narration: {
          avatarId: null,
          volume: 1.5,
          lines: [
            { id: 'l1', text: 'Oi', assetId: 'f1', start: 0.5, duration: 1.25 },
            { id: 'l2', text: 'Sem áudio', assetId: null, start: 0, duration: 0 },
            { id: 'l3', text: 'Tchau', assetId: 'f3', start: 2.2, duration: 0.8 }
          ]
        }
      }),
      1080,
      1920,
      exportDir,
      'job-voz',
      [true, true]
    )
    expect(plan.narrationAssetIds).toEqual(['f1', 'f3'])
    // Inputs: 2 clipes (0, 1), trilha (2), falas (3, 4).
    expect(plan.filter).toContain('[3:a]atrim=0:1.25,asetpts=PTS-STARTPTS,volume=1.5')
    expect(plan.filter).toContain('adelay=500|500[n0]')
    expect(plan.filter).toContain('[4:a]atrim=0:0.8')
    expect(plan.filter).toContain('adelay=2200|2200[n1]')
    expect(plan.filter).toContain('[n0][n1]amix=inputs=2:duration=longest:normalize=0[narr]')
    // Clipes de 2 s cada: o áudio é completado e cortado em 4 s, sem depender de -shortest.
    expect(plan.filter).toContain('[aout][narr]amix=inputs=2:duration=longest:normalize=0,apad=whole_dur=4,atrim=0:4[avoice]')
    expect(plan.audioLabel).toBe('[avoice]')
  })

  it('usa só as falas como áudio quando os clipes não têm som', () => {
    const plan = buildFilter(
      project({ narration: { avatarId: null, volume: 1, lines: [{ id: 'l1', text: 'Oi', assetId: 'f1', start: 0, duration: 1 }] } }),
      1080,
      1920,
      exportDir,
      'job-voz-2'
    )
    expect(plan.hasAudio).toBe(true)
    expect(plan.filter).toContain('[2:a]atrim=0:1')
    expect(plan.filter).toContain('[n0]anull[narr];[narr]apad=whole_dur=4,atrim=0:4[avoice]')
  })

  it('normaliza fps, timebase e formato no concat de vídeo', () => {
    const plan = buildFilter(project(), 1080, 1920, exportDir, 'job-1')

    expect(plan.hasAudio).toBe(false)
    expect(plan.externalAudioIndex).toBeNull()
    expect(plan.filter).toContain('fps=30')
    expect(plan.filter).toContain('settb=AVTB')
    expect(plan.filter).toContain('format=yuv420p')
    expect(plan.filter).toContain('concat=n=2:v=1:a=0')
    expect(plan.filter).toContain('expansion=none')
  })

  it('aplica volume por clipe apenas nos clipes com áudio', () => {
    const plan = buildFilter(project(), 1080, 1920, exportDir, 'job-2', [true, false])

    expect(plan.hasAudio).toBe(true)
    expect(plan.filter).toContain('[0:a]atrim=start=0:end=2')
    expect(plan.filter).toContain('volume=0.5')
    expect(plan.filter).not.toContain('[1:a]atrim')
    expect(plan.filter).toContain('[a0]anull[aclip]')
    expect(plan.filter).toContain('[aclip]anull[aout]')
  })

  it('concatena o áudio de vários clipes e mixa a faixa externa', () => {
    const plan = buildFilter(
      project({ audioAssetId: 'music' }),
      1080,
      1920,
      exportDir,
      'job-3',
      [true, true]
    )

    expect(plan.hasAudio).toBe(true)
    expect(plan.externalAudioIndex).toBe(2)
    expect(plan.filter).toContain('[a0][a1]concat=n=2:v=0:a=1[aclip]')
    expect(plan.filter).toContain('[2:a]volume=1')
    expect(plan.filter).toContain('amix=inputs=2:duration=longest:normalize=0')
  })

  it('usa apenas a faixa externa quando os clipes são mudos', () => {
    const plan = buildFilter(
      project({ audioAssetId: 'music', audioVolume: 0.8 }),
      1080,
      1920,
      exportDir,
      'job-4',
      [false, false]
    )

    expect(plan.hasAudio).toBe(true)
    expect(plan.filter).toContain('[2:a]volume=0.8')
    expect(plan.filter).toContain('[aext]anull[aout]')
    expect(plan.filter).not.toContain('amix')
  })

  it('rejeita trim inválido', () => {
    expect(() =>
      buildFilter(
        project({
          clips: [{ id: 'bad', assetId: 'a', name: 'Ruim', trimStart: 5, trimEnd: 2, volume: 1 }]
        }),
        1080,
        1920,
        exportDir,
        'job-5'
      )
    ).toThrow(/trim inválido/)
  })
  it('legenda destacada vira ASS no libass, sem drawtext de legenda', () => {
    const plan = buildFilter(
      project({ captionStyle: { preset: 'highlight', color: '#F5B23D' } }),
      1080,
      1920,
      exportDir,
      'job-ass'
    )
    expect(plan.filter).toContain('subtitles=filename=cap-job-ass-captions.ass')
    expect(plan.filter).not.toContain('textfile=cap-job-ass-0.txt')
    const ass = fs.readFileSync(path.join(exportDir, 'cap-job-ass-captions.ass'), 'utf8')
    expect(ass).toContain('Dialogue:')
    if (process.platform === 'win32' && fs.existsSync('C:/Windows/Fonts/arialbd.ttf')) {
      expect(plan.filter).toContain(':fontsdir=cap-job-ass-fonts')
      expect(fs.existsSync(path.join(exportDir, 'cap-job-ass-fonts', 'arialbd.ttf'))).toBe(true)
    }
    expect(removeTemporaryFiles(exportDir, 'job-ass')).toBeGreaterThanOrEqual(1)
    expect(fs.readdirSync(exportDir).filter((name) => name.startsWith('cap-job-ass'))).toEqual([])
  })

  it('destaque sem animação sai igual ao de antes; animado ganha alpha, y e tamanho por quadro', () => {
    const plain = buildFilter(
      project({ overlays: [{ id: 'o1', text: 'Oi', start: 1, end: 3, position: 'top' }] }),
      1080,
      1920,
      exportDir,
      'job-ov1'
    ).filter
    expect(plain).toContain('fontsize=56:fontcolor=white')
    expect(plain).toContain("boxborderw=12:x=(w-text_w)/2:y='80':enable='between(t,1,3)'")
    expect(plain).not.toContain('alpha=')

    const animated = buildFilter(
      project({
        overlays: [
          { id: 'o2', text: 'Sobe', start: 1, end: 3, position: 'bottom', animation: 'rise' },
          { id: 'o3', text: 'Pop', start: 4, end: 6, position: 'center', animation: 'pop' }
        ]
      }),
      1080,
      1920,
      exportDir,
      'job-ov2'
    ).filter
    expect(animated).toMatch(/y='h-th-80\+h\*0\.04\*\(1-\(1-pow\(1-clip\(\(t-1\)\/0\.3,0,1\),3\)\)\)'/)
    expect(animated).toMatch(/fontsize='56\*\(0\.8\+0\.2\*/)
    expect(animated.match(/alpha='/g)).toHaveLength(2)
  })
})
