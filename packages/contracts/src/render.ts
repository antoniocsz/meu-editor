export type RenderFormat = '9:16' | '16:9' | '1:1'
export type RenderStatus = 'queued' | 'running' | 'done' | 'error'

export interface RenderJob {
  id: string
  contentId: string
  format: RenderFormat
  status: RenderStatus
  outputPath: string | null
  error: string | null
  createdAt: string
  updatedAt: string
}

export interface RenderInput {
  format: RenderFormat
}
