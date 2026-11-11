import { Type, type Static } from '@sinclair/typebox'
import { AGENT_MODELS, type AgentModel } from './agents'
import type { ImageProviderId } from './providers'

/** Dimensões padrão do canvas de thumbnail — fonte única para rotas e repositório. */
export const THUMBNAIL_WIDTH = 1280
export const THUMBNAIL_HEIGHT = 720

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
    idea: Type.Optional(Type.String({ maxLength: 2000 })),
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

export interface ThumbnailArtResult {
  status: 'done' | 'unsupported' | 'error'
  provider: ImageProviderId
  assetId?: string
  /** Prompt visual produzido pelo agente. */
  prompt?: string
  runId?: string
  /** Custo da imagem em USD, quando o provider informa. */
  costUsd?: number
  message?: string
}
