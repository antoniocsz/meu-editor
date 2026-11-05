import { NotFoundError } from '@saas/contracts'
import type { Brand, Campaign, Content, Product, Scene, Script } from '@saas/contracts'
import type { Db } from '../../storage'
import { getBrand, getCampaign, getContent, getProduct } from '../studio/repository'
import { listScenes, listScripts } from '../writing/repository'

export interface ContentContextData {
  content: Pick<Content, 'title' | 'format' | 'status'>
  campaign: Campaign | null
  product: Product | null
  brand: Brand | null
  script: Script | null
  scenes: Scene[]
}

const NONE = 'não informado'
const text = (value: string | null | undefined) => value?.trim() || NONE

/** Formata o contexto da edição em markdown legível pelo agente. */
export function formatContentContext(data: ContentContextData): string {
  const lines = [
    '## Edição',
    `- Título: ${data.content.title}`,
    `- Formato: ${data.content.format}`,
    `- Status: ${data.content.status}`
  ]

  lines.push('', '## Campanha')
  if (!data.campaign) {
    lines.push('sem campanha')
  } else {
    lines.push(
      `- Nome: ${data.campaign.name}`,
      `- Objetivo: ${text(data.campaign.objective)}`,
      `- Público: ${text(data.campaign.audience)}`,
      `- Canais: ${data.campaign.channels.length > 0 ? data.campaign.channels.join(', ') : NONE}`
    )
  }

  if (data.product) {
    lines.push(
      '',
      '## Produto',
      `- Nome: ${data.product.name}`,
      `- Descrição: ${text(data.product.description)}`
    )
  }

  if (data.brand) {
    lines.push(
      '',
      '## Marca',
      `- Nome: ${data.brand.name}`,
      `- Tom: ${text(data.brand.tone)}`,
      `- Cores: ${data.brand.colors.length > 0 ? data.brand.colors.join(', ') : NONE}`
    )
  }

  if (data.script) {
    lines.push(
      '',
      `## Último roteiro (v${data.script.version})`,
      `- Hook: ${text(data.script.hook)}`,
      `- Corpo: ${text(data.script.body)}`,
      `- CTA: ${text(data.script.cta)}`
    )
  }

  if (data.scenes.length > 0) {
    lines.push('', '## Cenas')
    for (const scene of data.scenes) {
      lines.push(
        `- ${scene.position}. ${scene.title} (${scene.durationSeconds}s)`,
        `  - Visual: ${text(scene.visual)}`,
        `  - Fala: ${text(scene.dialogue)}`
      )
    }
  }

  return lines.join('\n')
}

function readOrNull<T>(read: () => T): T | null {
  try {
    return read()
  } catch (error) {
    if (error instanceof NotFoundError) return null
    throw error
  }
}

/**
 * Contexto read-only da edição: só campos do domínio, nunca caminho nem segredo.
 * Devolve '' quando não há edição (id ausente ou inexistente).
 */
export function buildContentContext(db: Db, contentId: string | null | undefined): string {
  if (!contentId) return ''

  const content = readOrNull(() => getContent(db, contentId))
  if (!content) return ''

  const campaignId = content.campaignId ?? null
  const campaign = campaignId ? readOrNull(() => getCampaign(db, campaignId)) : null

  const productId = campaign?.productId ?? null
  const product = productId ? readOrNull(() => getProduct(db, productId)) : null

  const brandId = product?.brandId ?? null
  const brand = brandId ? readOrNull(() => getBrand(db, brandId)) : null

  const script = listScripts(db, contentId)[0] ?? null
  const scenes = listScenes(db, contentId)

  return formatContentContext({ content, campaign, product, brand, script, scenes })
}
