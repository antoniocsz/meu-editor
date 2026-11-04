export interface VideoClip {
  id: string
  assetId: string
  name: string
  trimStart: number
  trimEnd: number
  volume: number
}

export interface VideoCaption {
  id: string
  text: string
  start: number
  end: number
}

export type OverlayPosition = 'top' | 'center' | 'bottom'

export interface VideoOverlay {
  id: string
  text: string
  start: number
  end: number
  position: OverlayPosition
}

export interface VideoProject {
  contentId: string
  clips: VideoClip[]
  captions: VideoCaption[]
  overlays: VideoOverlay[]
  audioAssetId: string | null
  audioVolume: number
  width: number
  height: number
  updatedAt: string
}

export interface VideoProjectInput {
  clips: VideoClip[]
  captions: VideoCaption[]
  overlays: VideoOverlay[]
  audioAssetId?: string | null
  audioVolume?: number
  width?: number
  height?: number
}
