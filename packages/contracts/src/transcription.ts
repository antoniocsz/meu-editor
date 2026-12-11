import type { VideoCaption } from './video'

/** Motores de transcrição: a API da OpenAI ou o whisper.cpp rodando na própria máquina. */
export type TranscriptionProviderId = 'openai' | 'local'

export const TRANSCRIPTION_PROVIDER_IDS = ['openai', 'local'] as const satisfies readonly TranscriptionProviderId[]

/** Estado da instalação do motor local (executável + modelo baixados sob demanda). */
export type LocalEngineState = 'missing' | 'downloading' | 'ready' | 'error'

export interface LocalEngineStatus {
  state: LocalEngineState
  /** 0–1 durante o download. */
  progress?: number
  /** Tamanho total do que falta baixar, em bytes (para mostrar antes de começar). */
  downloadBytes: number
  message?: string
}

export interface TranscriptionProviderInfo {
  id: TranscriptionProviderId
  name: string
  available: boolean
  reason?: string
  /** Só no motor local. */
  local?: LocalEngineStatus
}

export interface TranscriptionWord {
  text: string
  /** Segundos no vídeo final (já com trims e ordem dos clipes). */
  start: number
  end: number
}

export interface TranscribeInput {
  provider: TranscriptionProviderId
  /** Código ISO 639-1 (`pt`, `en`…); omitido = detectar. */
  language?: string
}

export interface TranscribeResult {
  provider: TranscriptionProviderId
  captions: VideoCaption[]
  words: TranscriptionWord[]
  durationSeconds: number
}

/** Teto de áudio por transcrição: evita mandar horas para a API ou travar a CPU. */
export const TRANSCRIBE_MAX_SECONDS = 20 * 60
