export interface Brand {
  id: string
  name: string
  colors: string[]
  fonts: string[]
  tone: string | null
  createdAt: string
  updatedAt: string
}

export interface BrandInput {
  name: string
  colors?: string[]
  fonts?: string[]
  tone?: string | null
}

export interface Product {
  id: string
  brandId: string | null
  name: string
  description: string | null
  createdAt: string
  updatedAt: string
}

export interface ProductInput {
  brandId?: string | null
  name: string
  description?: string | null
}

export type CampaignStatus = 'planned' | 'active' | 'paused' | 'done'

export interface Campaign {
  id: string
  productId: string | null
  name: string
  objective: string | null
  audience: string | null
  startDate: string | null
  endDate: string | null
  channels: string[]
  status: CampaignStatus
  createdAt: string
  updatedAt: string
}

export interface CampaignInput {
  productId?: string | null
  name: string
  objective?: string | null
  audience?: string | null
  startDate?: string | null
  endDate?: string | null
  channels?: string[]
  status?: CampaignStatus
}

export type ContentFormat = 'video' | 'image' | 'thumbnail' | 'carousel' | 'post'
export type ContentStatus = 'draft' | 'in_progress' | 'ready' | 'exported'

export interface Content {
  id: string
  campaignId: string | null
  title: string
  format: ContentFormat
  status: ContentStatus
  createdAt: string
  updatedAt: string
}

export interface ContentInput {
  campaignId?: string | null
  title: string
  format: ContentFormat
  status?: ContentStatus
}
