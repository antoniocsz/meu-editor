export type ImageProviderId = 'manual' | 'openai' | 'gemini' | 'comfyui'

export interface ImageProviderInfo {
  id: ImageProviderId
  name: string
  available: boolean
  reason?: string | undefined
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
