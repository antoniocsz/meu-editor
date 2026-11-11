import { NotFoundError, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from '@saas/contracts'
import type { AgentModel, ThumbnailArtInput, ThumbnailArtResult } from '@saas/contracts'
import type { Db } from '../../storage'
import { createAgentRun } from '../orchestration/repository'
import { runAgent } from '../orchestration/runner'
import { generateImage } from '../providers/image-providers'

type ContentRow = { title: string; format: string }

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
  const idea = input.idea?.trim() || 'arte de fundo para thumbnail, sem texto'
  const prompt = [
    `Conteúdo: "${content.title}" (${content.format}).`,
    `Briefing: ${idea}.`,
    'Crie a direção visual para um provider de imagem, deixando espaço para texto e um ponto focal claro.',
    'Responda no formato CONCEITO / PROMPT / TEXTO NA IMAGEM.'
  ].join('\n')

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
