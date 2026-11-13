import { NotFoundError, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from '@saas/contracts'
import type {
  AgentModel,
  ThumbnailArtInput,
  ThumbnailArtResult,
  ThumbnailPromptInput,
  ThumbnailPromptResult
} from '@saas/contracts'
import type { Db } from '../../storage'
import { createAgentRun } from '../orchestration/repository'
import { runAgent } from '../orchestration/runner'
import { generateImage } from '../providers/image-providers'

type ContentRow = { title: string; format: string }

const DEFAULT_AGENT_MODEL: AgentModel = 'glm-5.3-flash'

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

/** No refine, o prompt anterior é a base: o feedback é a única mudança autorizada. */
const REFINE_BASE_HEADING =
  'Prompt visual anterior (esta é a base; preserve os elementos que o feedback não pede para mudar):'

const REFINE_FEEDBACK_HEADING = 'Feedback do usuário (aplique exatamente este pedido):'

const REFINE_RULE =
  'Reescreva o prompt anterior aplicando somente o que o feedback pede. Não altere composição, ' +
  'paleta, iluminação, enquadramento ou estilo que o feedback não mencione, e não acrescente ' +
  'elementos novos. Mantenha o prompt em inglês.'

export interface ArtDirectorRequestInput {
  title: string
  format: string
  idea?: string | undefined
}

/** Título e formato são contexto secundário, nunca fonte de elementos visuais. */
function contextLine(title: string, format: string): string {
  return (
    `Contexto secundário (não use como fonte de elementos visuais): conteúdo "${title}", ` +
    `formato ${format}.`
  )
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
  const context = contextLine(title, input.format)

  const lines = [heading]
  if (!idea) lines.push(BRIEFING_WITHOUT_IDEA_NOTE)
  lines.push(FIDELITY_RULE, NO_TEXT_RULE, context, OUTPUT_FORMAT_RULE)
  return lines.join('\n')
}

export interface ArtPromptRequestInput extends ArtDirectorRequestInput {
  /** Prompt anterior: quando presente com `feedback`, entra o modo refine. */
  prompt?: string | undefined
  feedback?: string | undefined
}

/**
 * Pedido do endpoint de prompt. Sem o par `prompt` + `feedback` gera do zero (comportamento
 * one-shot); com o par, manda revisar o prompt anterior aplicando o feedback. A rota barra
 * `prompt` sem `feedback` com 400 — aqui o par incompleto não revisa às cegas.
 */
export function buildPromptRequest(input: ArtPromptRequestInput): string {
  const previous = input.prompt?.trim() ?? ''
  const feedback = input.feedback?.trim() ?? ''
  if (!previous || !feedback) return buildArtDirectorRequest(input)

  return [
    `${REFINE_BASE_HEADING} "${previous}"`,
    `${REFINE_FEEDBACK_HEADING} "${feedback}"`,
    REFINE_RULE,
    NO_TEXT_RULE,
    contextLine(input.title.trim(), input.format),
    OUTPUT_FORMAT_RULE
  ].join('\n')
}

/** O agente pode responder com seções; usamos só o bloco PROMPT. */
export function extractVisualPrompt(output: string): string {
  const match = output.match(/PROMPT:\s*([\s\S]*?)(?:\n\s*TEXTO NA IMAGEM:|\n\s*TEXTO:|$)/i)
  return (match?.[1] ?? output).trim().slice(0, 4000)
}

/**
 * Resultado do agente de arte: o prompt pronto, ou o erro com o run que o registrou.
 * Quem chama decide o transporte (o `/art` responde 502 quando o agente falha).
 */
export type ThumbnailPromptOutcome =
  | ({ status: 'done' } & ThumbnailPromptResult)
  | { status: 'error'; runId: string; message: string }

function findContent(db: Db, contentId: string): ContentRow {
  const content = db
    .prepare('SELECT title, format FROM contents WHERE id = ?')
    .get(contentId) as ContentRow | undefined
  if (!content) throw new NotFoundError(`conteúdo não encontrado: ${contentId}`)
  return content
}

/** Roda o agente de arte e grava o `AgentRun` — nunca chama provider de imagem. */
async function runArtDirector(
  db: Db,
  contentId: string,
  request: string,
  model: AgentModel
): Promise<ThumbnailPromptOutcome> {
  const result = await runAgent({ skill: 'art-director', prompt: request, model })
  const run = createAgentRun(db, {
    contentId,
    skill: 'art-director',
    model,
    prompt: request,
    output: result.output,
    status: result.error ? 'error' : 'done',
    error: result.error
  })

  if (result.error) return { status: 'error', runId: run.id, message: result.error }

  const prompt = extractVisualPrompt(result.output)
  if (!prompt) {
    return { status: 'error', runId: run.id, message: 'o agente não devolveu um prompt visual' }
  }
  return { status: 'done', prompt, runId: run.id }
}

/** Gera/revisa só o prompt. Sem provider e sem asset: o custo aqui é apenas a rodada do agente. */
export async function generateArtPrompt(
  db: Db,
  contentId: string,
  input: ThumbnailPromptInput
): Promise<ThumbnailPromptOutcome> {
  const content = findContent(db, contentId)
  const request = buildPromptRequest({
    title: content.title,
    format: content.format,
    idea: input.idea,
    prompt: input.prompt,
    feedback: input.feedback
  })
  return runArtDirector(db, contentId, request, input.model ?? DEFAULT_AGENT_MODEL)
}

export async function generateThumbnailArt(
  db: Db,
  contentId: string,
  input: ThumbnailArtInput
): Promise<ThumbnailArtResult> {
  const content = findContent(db, contentId)
  const explicitPrompt = input.prompt?.trim()

  let visualPrompt: string
  let runId: string | undefined
  if (explicitPrompt) {
    // Prompt explícito: o usuário já escreveu o visual, então o agente não roda.
    visualPrompt = explicitPrompt
  } else {
    const request = buildArtDirectorRequest({
      title: content.title,
      format: content.format,
      idea: input.idea
    })
    const outcome = await runArtDirector(db, contentId, request, input.model ?? DEFAULT_AGENT_MODEL)
    if (outcome.status === 'error') {
      return {
        status: 'error',
        provider: input.provider,
        runId: outcome.runId,
        message: outcome.message
      }
    }
    visualPrompt = outcome.prompt
    runId = outcome.runId
  }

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
    ...(runId ? { runId } : {}),
    prompt: visualPrompt,
    ...(image.assetId ? { assetId: image.assetId } : {}),
    ...(image.costUsd === undefined ? {} : { costUsd: image.costUsd }),
    ...(image.message ? { message: image.message } : {})
  }
}
