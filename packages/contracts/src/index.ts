// Tipos, erros, eventos e EventBus compartilhados entre apps e módulos.
// Nenhum módulo importa outro módulo diretamente — sempre via eventos aqui.

export type TenantId = string

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface ListParams {
  page?: number
  pageSize?: number
  search?: string
}

export class DomainError extends Error {}
export class NotFoundError extends DomainError {}
export class ForbiddenError extends DomainError {}

export interface DomainEvent {
  type: string
  occurredAt: Date
}

export interface EventBus {
  publish(event: DomainEvent): Promise<void>
}

export * from './studio'
export * from './writing'
export * from './assets'
export * from './thumbnails'
export * from './agents'
export * from './video'
export * from './render'
export * from './providers'
export * from './transcription'
export * from './captions'
export * from './beats'
export * from './overlay-motion'
export * from './avatar-motion'
export * from './openverse'
export * from './avatars'
export * from './narration'
export * from './lipsync'
export * from './avatar-styles'
export * from './speech'
