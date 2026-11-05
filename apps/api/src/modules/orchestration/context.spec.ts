import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../storage'
import { openDb } from '../../storage'
import { createBrand, createCampaign, createContent, createProduct } from '../studio/repository'
import { createScene, createScript } from '../writing/repository'
import { buildContentContext, formatContentContext } from './context'

describe('buildContentContext', () => {
  let db: Db
  let contentId = ''

  beforeAll(() => {
    db = openDb(':memory:')
    const brand = createBrand(db, {
      name: 'Marca Aurora',
      colors: ['#111', '#eee'],
      tone: 'direto'
    })
    const product = createProduct(db, {
      brandId: brand.id,
      name: 'Café Aurora',
      description: 'Torra média'
    })
    const campaign = createCampaign(db, {
      productId: product.id,
      name: 'Lançamento de inverno',
      objective: 'vender o kit de inverno',
      audience: 'jovens de 20 a 30 anos',
      channels: ['tiktok', 'reels']
    })
    const content = createContent(db, {
      campaignId: campaign.id,
      title: 'Vídeo de lançamento',
      format: 'video'
    })
    contentId = content.id
    createScript(db, contentId, { hook: 'Hook antigo', body: 'Corpo antigo', cta: 'CTA antigo' })
    createScript(db, contentId, { hook: 'Hook novo', body: 'Corpo novo', cta: 'CTA novo' })
    createScene(db, contentId, {
      title: 'Cena 1',
      visual: 'Plano fechado no café',
      dialogue: 'Fala 1',
      durationSeconds: 5
    })
    createScene(db, contentId, {
      title: 'Cena 2',
      visual: 'Mesa posta',
      dialogue: 'Fala 2',
      durationSeconds: 7
    })
  })

  afterAll(() => {
    db.close()
  })

  it('devolve vazio sem contentId ou com conteúdo inexistente', () => {
    expect(buildContentContext(db, null)).toBe('')
    expect(buildContentContext(db, 'nao-existe')).toBe('')
  })

  it('monta o contexto com edição, campanha, produto, marca, roteiro e cenas', () => {
    const context = buildContentContext(db, contentId)

    expect(context).toContain('## Edição')
    expect(context).toContain('- Título: Vídeo de lançamento')
    expect(context).toContain('- Formato: video')
    expect(context).toContain('- Status: draft')

    expect(context).toContain('- Nome: Lançamento de inverno')
    expect(context).toContain('- Objetivo: vender o kit de inverno')
    expect(context).toContain('- Público: jovens de 20 a 30 anos')
    expect(context).toContain('- Canais: tiktok, reels')
    expect(context).not.toContain('sem campanha')

    expect(context).toContain('- Nome: Café Aurora')
    expect(context).toContain('- Descrição: Torra média')
    expect(context).toContain('- Nome: Marca Aurora')
    expect(context).toContain('- Tom: direto')
    expect(context).toContain('- Cores: #111, #eee')

    expect(context).toContain('## Último roteiro (v2)')
    expect(context).toContain('- Hook: Hook novo')
    expect(context).not.toContain('Hook antigo')
    expect(context).toContain('- Corpo: Corpo novo')
    expect(context).toContain('- CTA: CTA novo')

    expect(context).toContain('- 1. Cena 1 (5s)')
    expect(context).toContain('  - Visual: Plano fechado no café')
    expect(context).toContain('  - Fala: Fala 1')
    expect(context).toContain('- 2. Cena 2 (7s)')
  })

  it('escreve "sem campanha" quando a edição não tem campanha', () => {
    const context = formatContentContext({
      content: { title: 'Peça solta', format: 'post', status: 'draft' },
      campaign: null,
      product: null,
      brand: null,
      script: null,
      scenes: []
    })

    expect(context).toContain('- Título: Peça solta')
    expect(context).toContain('sem campanha')
    expect(context).not.toContain('## Último roteiro')
    expect(context).not.toContain('## Cenas')
  })
})
