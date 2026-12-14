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
  width: 1080,
  height: 1920,
  updatedAt: '',
  ...patch
})

afterAll(() => {
  fs.rmSync(exportDir, { recursive: true, force: true })
})

describe('buildFilter', () => {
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
})
