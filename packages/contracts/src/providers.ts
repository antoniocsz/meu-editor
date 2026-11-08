export type ImageProviderId = 'manual' | 'openai' | 'openrouter' | 'gemini' | 'comfyui'

export interface ImageProviderInfo {
  id: ImageProviderId
  name: string
  available: boolean
  reason?: string | undefined
  /** Modelo resolvido pela env do servidor, quando o provider permite escolhê-lo. */
  model?: string | undefined
}

export interface ImageGenerateInput {
  provider: ImageProviderId
  prompt: string
  contentId?: string | null
  width?: number
  height?: number
}

export interface ImageGenerateResult {
  provider: ImageProviderId
  status: 'done' | 'unsupported' | 'error'
  assetId?: string
  message?: string
}
