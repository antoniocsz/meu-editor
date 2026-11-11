import { NotFoundError, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from '@saas/contracts'
import type { AgentModel, ThumbnailArtInput, ThumbnailArtResult } from '@saas/contracts'
import type { Db } from '../../storage'
import { createAgentRun } from '../orchestration/repository'
import { runAgent } from '../orchestration/runner'
import { generateImage } from '../providers/image-providers'

type ContentRow = { title: string; format: string }

/** Mesmo teto do `idea` no contrato: mantém o pedido abaixo de `MAX_PROMPT_CHARS`. */
const MAX_BRIEFING_CHARS = 2000

/** Título como briefing mínimo: o agente pode compor o resto, sem inventar assunto. */
const BRIEFING_WITHOUT_IDEA_NOTE =
  'Sem briefing visual: componha o restante livremente (composição, iluminação, paleta), ' +
  'sem acrescentar assunto que o título não peça.'

/** O briefing é lista de restrições; o pedido repete a regra porque é onde o modelo inventa. */
const FIDELITY_RULE =
  'Traduza o briefing para um prompt de imagem em inglês, literalmente: cada substantivo e ' +
  'adjetivo do briefing precisa de um correspondente direto. Não acrescente elementos que não ' +
  'estejam no briefing (pessoa, objeto, cor, estilo, texto, marca). Se faltar detalhe, mantenha ' +
  'genérico em vez de inventar. Sem adjetivos de marketing ("cinematic", "epic", "masterpiece") ' +
  'a menos que o briefing peça.'

/** O texto da thumbnail é desenhado no canvas do editor, nunca pelo provider de imagem. */
const NO_TEXT_RULE =
  'O texto é desenhado depois no editor: termine o PROMPT com ' +
  '"no text, no letters, no watermark, no logos".'

const OUTPUT_FORMAT_RULE =
  'Responda no formato CONCEITO / PROMPT / TEXTO NA IMAGEM; só o bloco PROMPT vai para o provider.'

export interface ArtDirectorRequestInput {
  title: string
  format: string
  idea?: string | undefined
}

/**
 * Monta o pedido ao agente de arte. O briefing do usuário entra literalmente entre aspas como
 * lista de restrições; título e formato são contexto secundário, não fonte de elementos visuais.
 */
export function buildArtDirectorRequest(input: ArtDirectorRequestInput): string {
  const title = input.title.trim()
  const idea = input.idea?.trim() ?? ''
  const briefing = (idea || title).slice(0, MAX_BRIEFING_CHARS)
  const heading = idea
    ? `Briefing do usuário (obrigatório, use exatamente estes elementos): "${briefing}".`
    : `Briefing do usuário (obrigatório, use exatamente estes elementos do título): "${briefing}".`
  const context =
    `Contexto secundário (não use como fonte de elementos visuais): conteúdo "${title}", ` +
    `formato ${input.format}.`

  const lines = [heading]
  if (!idea) lines.push(BRIEFING_WITHOUT_IDEA_NOTE)
  lines.push(FIDELITY_RULE, NO_TEXT_RULE, context, OUTPUT_FORMAT_RULE)
  return lines.join('\n')
}

/** O agente pode responder com seções; usamos só o bloco PROMPT. */
export function extractVisualPrompt(output: string): string {
  const match = output.match(/PROMPT:\s*([\s\S]*?)(?:\n\s*TEXTO NA IMAGEM:|\n\s*TEXTO:|$)/i)
  return (match?.[1] ?? output).trim().slice(0, 4000)
}

export async function generateThumbnailArt(
  db: Db,
  contentId: string,
  input: ThumbnailArtInput
): Promise<ThumbnailArtResult> {
  const content = db
    .prepare('SELECT title, format FROM contents WHERE id = ?')
    .get(contentId) as ContentRow | undefined
  if (!content) throw new NotFoundError(`conteúdo não encontrado: ${contentId}`)

  const model: AgentModel = input.model ?? 'glm-5.3-flash'
  const prompt = buildArtDirectorRequest({
    title: content.title,
    format: content.format,
    idea: input.idea
  })

  const result = await runAgent({ skill: 'art-director', prompt, model })
  const run = createAgentRun(db, {
    contentId,
    skill: 'art-director',
    model,
    prompt,
    output: result.output,
    status: result.error ? 'error' : 'done',
    error: result.error
  })

  if (result.error) {
    return {
      status: 'error',
      provider: input.provider,
      runId: run.id,
      message: result.error
    }
  }

  const visualPrompt = extractVisualPrompt(result.output)
  const title = content.title.trim()
  const image = await generateImage(db, {
    provider: input.provider,
    prompt: visualPrompt,
    contentId,
    ...(title ? { name: `Arte — ${title}` } : {}),
    width: input.width ?? THUMBNAIL_WIDTH,
    height: input.height ?? THUMBNAIL_HEIGHT
  })

  return {
    status: image.status,
    provider: input.provider,
    runId: run.id,
    prompt: visualPrompt,
    ...(image.assetId ? { assetId: image.assetId } : {}),
    ...(image.costUsd === undefined ? {} : { costUsd: image.costUsd }),
    ...(image.message ? { message: image.message } : {})
  }
}
