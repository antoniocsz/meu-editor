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

/**
 * Famílias tipográficas do editor. `sans`/`serif`/`mono` usam stack do sistema;
 * `bebas`/`anton`/`archivo` vêm do `next/font` (variáveis CSS `--font-*` no `<html>`).
 */
export const THUMBNAIL_FONT_FAMILIES = [
  'sans',
  'serif',
  'mono',
  'bebas',
  'anton',
  'archivo'
] as const

export type ThumbnailFontFamily = (typeof THUMBNAIL_FONT_FAMILIES)[number]

/** Rótulos dos controles, na mesma ordem de `THUMBNAIL_FONT_FAMILIES`. */
export const THUMBNAIL_FONT_FAMILY_LABELS = {
  sans: 'Sans (sistema)',
  serif: 'Serif (sistema)',
  mono: 'Mono (sistema)',
  bebas: 'Bebas Neue',
  anton: 'Anton',
  archivo: 'Archivo Black'
} as const satisfies Record<ThumbnailFontFamily, string>

/**
 * Pesos aceitos pelo config. As famílias display (Bebas/Anton/Archivo) só têm o 400
 * real: o canvas mantém o peso 400 nelas e não tenta sintetizar negrito.
 */
export const THUMBNAIL_FONT_WEIGHTS = [400, 600, 700, 900] as const

export type ThumbnailFontWeight = (typeof THUMBNAIL_FONT_WEIGHTS)[number]

export const THUMBNAIL_TEXT_ALIGNS = ['left', 'center'] as const

export type ThumbnailTextAlign = (typeof THUMBNAIL_TEXT_ALIGNS)[number]

export const THUMBNAIL_TEXT_POSITIONS = ['top', 'center', 'bottom'] as const

export type ThumbnailTextPosition = (typeof THUMBNAIL_TEXT_POSITIONS)[number]

export interface ThumbnailTextStroke {
  width: number
  color: string
}

export interface ThumbnailTextDefaults {
  fontFamily: ThumbnailFontFamily
  fontWeight: ThumbnailFontWeight
  uppercase: boolean
  align: ThumbnailTextAlign
  verticalAlign: ThumbnailTextPosition
  lineHeight: number
  shadow: boolean
  stroke: ThumbnailTextStroke | null
}

/**
 * Defaults do texto compartilhados pelo canvas e pela UI. Configs salvas antes da
 * tipografia não têm esses campos e o canvas cai exatamente neles.
 */
export const THUMBNAIL_TEXT_DEFAULTS = {
  fontFamily: 'sans',
  fontWeight: 700,
  uppercase: false,
  align: 'left',
  verticalAlign: 'bottom',
  lineHeight: 1.05,
  shadow: true,
  stroke: null
} as const satisfies ThumbnailTextDefaults

const ThumbnailTextStrokeSchema = Type.Object(
  {
    width: Type.Number({ minimum: 0, maximum: 40 }),
    color: Type.String()
  },
  { additionalProperties: false }
)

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
    overlay: Type.Optional(Type.Number({ minimum: 0, maximum: 0.9 })),
    fontFamily: Type.Optional(
      Type.Union(THUMBNAIL_FONT_FAMILIES.map((family) => Type.Literal(family)))
    ),
    fontWeight: Type.Optional(
      Type.Union(THUMBNAIL_FONT_WEIGHTS.map((weight) => Type.Literal(weight)))
    ),
    uppercase: Type.Optional(Type.Boolean()),
    align: Type.Optional(
      Type.Union(THUMBNAIL_TEXT_ALIGNS.map((align) => Type.Literal(align)))
    ),
    verticalAlign: Type.Optional(
      Type.Union(THUMBNAIL_TEXT_POSITIONS.map((position) => Type.Literal(position)))
    ),
    /** Multiplicador do tamanho da fonte para avançar as linhas (1.05 = padrão). */
    lineHeight: Type.Optional(Type.Number({ minimum: 0.8, maximum: 2 })),
    shadow: Type.Optional(Type.Boolean()),
    stroke: Type.Optional(Type.Union([ThumbnailTextStrokeSchema, Type.Null()]))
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
    ),
    /** Asset de imagem enviado ao agente (anexo) e ao provider (`input_references`). */
    referenceAssetId: Type.Optional(Type.Union([Type.String(), Type.Null()]))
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
    model: Type.Optional(Type.Union(AGENT_MODEL_IDS.map((model) => Type.Literal(model)))),
    /** Imagem que o agente precisa olhar para escrever o prompt (anexo multimodal). */
    referenceAssetId: Type.Optional(Type.Union([Type.String(), Type.Null()]))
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
