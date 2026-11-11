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
  /** Nome legível do asset; sem ele o asset fica com o prompt truncado. */
  name?: string
  width?: number
  height?: number
}

export interface ImageGenerateResult {
  provider: ImageProviderId
  status: 'done' | 'unsupported' | 'error'
  assetId?: string
  /** Custo da imagem em USD, quando o provider informa (OpenAI não informa). */
  costUsd?: number
  message?: string
}
