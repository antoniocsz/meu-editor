import type { AgentModel } from './agents'
import type { ImageProviderId } from './providers'

export interface ThumbnailConfig {
  backgroundAssetId?: string | null
  backgroundColor?: string
  title?: string
  subtitle?: string
  titleColor?: string
  subtitleColor?: string
  titleSize?: number
  subtitleSize?: number
  overlay?: number
}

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

export interface ThumbnailInput {
  name?: string
  width?: number
  height?: number
  config?: ThumbnailConfig
}

export interface ThumbnailArtInput {
  /** Briefing opcional; sem ele o agente usa o título do conteúdo. */
  idea?: string
  provider: ImageProviderId
  model?: AgentModel
  width?: number
  height?: number
}

export interface ThumbnailArtResult {
  status: 'done' | 'unsupported' | 'error'
  provider: ImageProviderId
  assetId?: string
  /** Prompt visual produzido pelo agente. */
  prompt?: string
  runId?: string
  message?: string
}
