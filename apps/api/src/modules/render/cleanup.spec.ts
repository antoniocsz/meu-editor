import { afterAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { VideoProject } from '@saas/contracts'
import { openDb } from '../../storage'
import { createBrand, createCampaign, createContent, createProduct } from '../studio/repository'
import { buildFilter, cleanupOrphanExports, removeTemporaryFiles } from './renderer'

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cleanup-test-'))
const previousDataDir = process.env.DATA_DIR

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true })
  if (previousDataDir === undefined) delete process.env.DATA_DIR
  else process.env.DATA_DIR = previousDataDir
})

const project = (): VideoProject => ({
  contentId: 'content',
  clips: [{ id: 'c1', assetId: 'a1', name: 'Cena', trimStart: 0, trimEnd: 2, volume: 1 }],
  captions: [{ id: 'cap', text: 'Olá', start: 0, end: 1 }],
  overlays: [{ id: 'ov', text: 'CTA', start: 0, end: 1, position: 'bottom' }],
  captionStyle: { preset: 'box', color: '#F5B23D' },
  audioAssetId: null,
  audioVolume: 1,
  narration: { avatarId: null, volume: 1, lines: [] },
  width: 1080,
  height: 1920,
  updatedAt: ''
})

describe('limpeza de render', () => {
  it('remove textos temporários de legenda e overlay', () => {
    const exportDir = path.join(root, 'tmp-export')
    fs.mkdirSync(exportDir, { recursive: true })
    buildFilter(project(), 1080, 1920, exportDir, 'job-1')

    expect(fs.readdirSync(exportDir).sort()).toEqual(['cap-job-1-0.txt', 'ov-job-1-0.txt'])
    expect(removeTemporaryFiles(exportDir, 'job-1')).toBe(2)
    expect(fs.readdirSync(exportDir)).toEqual([])
  })

  it('remove exports de conteúdo inexistente e preserva os válidos', () => {
    process.env.DATA_DIR = root
    const db = openDb(':memory:')
    const brand = createBrand(db, { name: 'Marca' })
    const product = createProduct(db, { brandId: brand.id, name: 'Produto' })
    const campaign = createCampaign(db, { productId: product.id, name: 'Campanha' })
    const content = createContent(db, { campaignId: campaign.id, title: 'Vídeo', format: 'video' })

    const exportsRoot = path.join(root, 'exports')
    fs.mkdirSync(path.join(exportsRoot, content.id), { recursive: true })
    fs.writeFileSync(path.join(exportsRoot, content.id, 'ok.mp4'), 'video')
    fs.mkdirSync(path.join(exportsRoot, 'orfao'), { recursive: true })
    fs.writeFileSync(path.join(exportsRoot, 'orfao', 'old.mp4'), 'video')

    expect(cleanupOrphanExports(db)).toBe(1)
    expect(fs.existsSync(path.join(exportsRoot, content.id, 'ok.mp4'))).toBe(true)
    expect(fs.existsSync(path.join(exportsRoot, 'orfao'))).toBe(false)
  })
})
