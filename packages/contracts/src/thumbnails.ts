import { Type, type Static } from '@sinclair/typebox'
import { AGENT_MODELS, type AgentModel } from './agents'
import type { ImageProviderId } from './providers'

/** Dimensões padrão do canvas de thumbnail — fonte única para rotas e repositório. */
export const THUMBNAIL_WIDTH = 1280
export const THUMBNAIL_HEIGHT = 720

/**
 * Teto do prompt visual (explícito ou vindo do agente). Espelha o `MAX_PROMPT_CHARS` do runner:
 * o texto entra inteiro no pedido ao agente e no payload do provider, então os dois precisam
 * concordar. `@saas/contracts` não pode importar de `apps/api`, por isso o valor é replicado.
 */
export const THUMBNAIL_PROMPT_MAX_CHARS = 8000

/** Briefing e feedback são curtos de propósito: entram inteiros no pedido do agente. */
export const THUMBNAIL_IDEA_MAX_CHARS = 2000
export const THUMBNAIL_FEEDBACK_MAX_CHARS = 1000

export const ThumbnailConfigSchema = Type.Object(
  {
    backgroundAssetId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
    backgroundColor: Type.Optional(Type.String()),
    title: Type.Optional(Type.String()),
    subtitle: Type.Optional(Type.String()),
    titleColor: Type.Optional(Type.String()),
    subtitleColor: Type.Optional(Type.String()),
    titleSize: Type.Optional(Type.Number({ minimum: 8, maximum: 200 })),
    subtitleSize: Type.Optional(Type.Number({ minimum: 8, maximum: 160 })),
    overlay: Type.Optional(Type.Number({ minimum: 0, maximum: 0.9 }))
  },
  { additionalProperties: false }
)

export type ThumbnailConfig = Static<typeof ThumbnailConfigSchema>

export interface Thumbnail {
  id: string
  contentId: string
  name: string
  width: number
  height: number
  config: ThumbnailConfig
  createdAt: string
  updatedAt: string
}

export const ThumbnailInputSchema = Type.Object(
  {
    name: Type.Optional(Type.String({ minLength: 1 })),
    width: Type.Optional(Type.Integer({ minimum: 64, maximum: 4096 })),
    height: Type.Optional(Type.Integer({ minimum: 64, maximum: 4096 })),
    config: Type.Optional(ThumbnailConfigSchema)
  },
  { additionalProperties: false }
)

export type ThumbnailInput = Static<typeof ThumbnailInputSchema>

const IMAGE_PROVIDER_IDS = [
  'manual',
  'openai',
  'openrouter',
  'gemini',
  'comfyui'
] as const satisfies readonly ImageProviderId[]

const AGENT_MODEL_IDS = Object.keys(AGENT_MODELS) as AgentModel[]

export const ThumbnailArtInputSchema = Type.Object(
  {
    idea: Type.Optional(Type.String({ maxLength: THUMBNAIL_IDEA_MAX_CHARS })),
    /** Prompt visual pronto: quando presente, o `/art` não chama o agente. */
    prompt: Type.Optional(Type.String({ maxLength: THUMBNAIL_PROMPT_MAX_CHARS })),
    provider: Type.Union(IMAGE_PROVIDER_IDS.map((provider) => Type.Literal(provider))),
    model: Type.Optional(Type.Union(AGENT_MODEL_IDS.map((model) => Type.Literal(model)))),
    width: Type.Optional(
      Type.Integer({ minimum: 64, maximum: 4096, default: THUMBNAIL_WIDTH })
    ),
    height: Type.Optional(
      Type.Integer({ minimum: 64, maximum: 4096, default: THUMBNAIL_HEIGHT })
    )
  },
  { additionalProperties: false }
)

export type ThumbnailArtInput = Static<typeof ThumbnailArtInputSchema>

/**
 * Entrada do endpoint só-prompt: sem `prompt` gera do zero a partir do briefing (`idea` ou
 * título); com `prompt` + `feedback` revisa o prompt anterior aplicando o feedback.
 */
export const ThumbnailPromptInputSchema = Type.Object(
  {
    idea: Type.Optional(Type.String({ maxLength: THUMBNAIL_IDEA_MAX_CHARS })),
    prompt: Type.Optional(Type.String({ maxLength: THUMBNAIL_PROMPT_MAX_CHARS })),
    feedback: Type.Optional(Type.String({ maxLength: THUMBNAIL_FEEDBACK_MAX_CHARS })),
    model: Type.Optional(Type.Union(AGENT_MODEL_IDS.map((model) => Type.Literal(model))))
  },
  { additionalProperties: false }
)

export type ThumbnailPromptInput = Static<typeof ThumbnailPromptInputSchema>

/** Resposta 200 do endpoint de prompt: o visual revisado e o run auditado. */
export interface ThumbnailPromptResult {
  prompt: string
  runId: string
}

export interface ThumbnailArtResult {
  status: 'done' | 'unsupported' | 'error'
  provider: ImageProviderId
  assetId?: string
  /** Prompt visual usado pelo provider: veio do agente ou foi escrito pelo usuário. */
  prompt?: string
  /** Run do agente; ausente quando o `/art` recebeu `prompt` explícito. */
  runId?: string
  /** Custo da imagem em USD, quando o provider informa. */
  costUsd?: number
  message?: string
}
