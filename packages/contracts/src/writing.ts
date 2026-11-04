export type ScriptStatus = 'draft' | 'review' | 'approved'

export interface Script {
  id: string
  contentId: string
  version: number
  hook: string
  body: string
  cta: string
  status: ScriptStatus
  createdAt: string
  updatedAt: string
}

export interface ScriptInput {
  hook?: string
  body?: string
  cta?: string
  status?: ScriptStatus
}

export interface Scene {
  id: string
  contentId: string
  position: number
  title: string
  visual: string
  dialogue: string
  durationSeconds: number
  createdAt: string
  updatedAt: string
}

export interface SceneInput {
  title: string
  visual?: string
  dialogue?: string
  durationSeconds?: number
}
