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
