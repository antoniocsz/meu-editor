export type ImageProviderId = 'manual' | 'openai' | 'openrouter' | 'gemini' | 'comfyui'

/**
 * Teto por imagem de referência. Sem resize (nenhuma dependência nova): o arquivo vai inteiro
 * em base64 no payload, então API e UI compartilham o mesmo número para validar e avisar.
 */
export const IMAGE_REFERENCE_MAX_BYTES = 5 * 1024 * 1024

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
  /**
   * Assets de imagem usados como referência visual. O adaptador resolve o arquivo pelo
   * storage — o caminho nunca vem do cliente.
   */
  referenceAssetIds?: string[]
}

export interface ImageGenerateResult {
  provider: ImageProviderId
  status: 'done' | 'unsupported' | 'error'
  assetId?: string
  /** Custo da imagem em USD, quando o provider informa (OpenAI não informa). */
  costUsd?: number
  message?: string
}
