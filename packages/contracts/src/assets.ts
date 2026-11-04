export type AssetKind = 'image' | 'video' | 'audio' | 'thumbnail' | 'document'

export interface Asset {
  id: string
  contentId: string | null
  name: string
  kind: AssetKind
  mime: string
  size: number
  width: number | null
  height: number | null
  durationSeconds: number | null
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface AssetPatch {
  name?: string
  contentId?: string | null
  kind?: AssetKind
  tags?: string[]
}
