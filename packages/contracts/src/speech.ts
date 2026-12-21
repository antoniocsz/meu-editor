import { Type, type Static } from '@sinclair/typebox'

/** Serviços que geram a fala do avatar. */
export const SPEECH_PROVIDERS = ['elevenlabs', 'openrouter'] as const
export type SpeechProviderId = (typeof SPEECH_PROVIDERS)[number]

/**
 * Como o avatar fala. Na ElevenLabs a voz é sempre clonada das gravações (modelo e voz ficam
 * `null`). No OpenRouter, `voice` `null` num modelo que clona usa as gravações do avatar; senão é
 * uma voz pronta do modelo.
 */
export interface AvatarVoice {
  provider: SpeechProviderId
  model: string | null
  voice: string | null
  /**
   * Jeito de falar mandado como `instructions` aos modelos que aceitam (Gemini, Fish, Qwen…);
   * `null` não manda nada.
   */
  style: string | null
}

export const DEFAULT_AVATAR_VOICE: AvatarVoice = { provider: 'elevenlabs', model: null, voice: null, style: null }

/** Jeito de falar sugerido: tira o tom de locutor e deixa a fala mais humana. */
export const NATURAL_SPEECH_STYLE =
  'Fale em português do Brasil de um jeito natural e caloroso, como numa conversa com um amigo: ' +
  'entonação viva, ritmo tranquilo, pausas naturais e um sorriso na voz, sem soar como locutor.'

export const AvatarVoiceSchema = Type.Object(
  {
    provider: Type.Union(SPEECH_PROVIDERS.map((id) => Type.Literal(id))),
    model: Type.Union([Type.String({ minLength: 1, maxLength: 200 }), Type.Null()]),
    voice: Type.Union([Type.String({ minLength: 1, maxLength: 200 }), Type.Null()]),
    style: Type.Optional(Type.Union([Type.String({ maxLength: 500 }), Type.Null()]))
  },
  { additionalProperties: false }
)
export type AvatarVoiceInput = Static<typeof AvatarVoiceSchema>

/** Modelo de fala do catálogo do OpenRouter, resumido para a tela. */
export interface SpeechModelInfo {
  id: string
  name: string
  description: string
  /** Aceita um trecho de áudio de referência e fala com aquela voz (clonagem sem guardar nada). */
  cloning: boolean
  /** Vozes prontas do modelo; vazia quando o modelo não publica a lista. */
  voices: string[]
  /** Vozes em português (pt-BR primeiro), um subconjunto de `voices`. */
  portugueseVoices: string[]
  /** Formatos de saída aceitos (mp3, wav, pcm). */
  formats: string[]
  /** Entre os sugeridos para português. */
  recommended: boolean
  /** Aceita o jeito de falar em texto livre (`instructions`). */
  instructions: boolean
}

/** Modelo sugerido quando o criador escolhe o OpenRouter: clona a voz e fala português. */
export const DEFAULT_OPENROUTER_SPEECH_MODEL = 'fish-audio/s2.1-pro'

/**
 * Sugeridos para português, na ordem em que aparecem: clonagem primeiro, depois os mais expressivos
 * (Gemini aceita o jeito de falar; ElevenLabs v3 fala português com as vozes prontas) e os que têm
 * vozes com nome em pt-BR.
 */
export const RECOMMENDED_SPEECH_MODELS: readonly string[] = [
  'fish-audio/s2.1-pro',
  'fish-audio/s3-pro',
  'heygen/heygen-voice-1',
  'google/gemini-3.8-flash-tts',
  'elevenlabs/eleven-v3',
  'microsoft/mai-voice-2.1',
  'microsoft/mai-voice-2.1-flash',
  'hexgrad/kokoro-82m',
  'deepgram/flux-tts',
  'qwen/qwen-audio-3.1-tts-flash',
  'elevenlabs/eleven-multilingual-v2'
]

/** Voz em português pelo nome: `pt-BR-…`, `…_pt_br`, `…-pt`, `pf_`/`pm_` (Kokoro), "portuguese". */
export function isPortugueseVoice(voice: string): boolean {
  return (
    /(^|[^a-z])pt([-_]br)?([^a-z]|$)/i.test(voice) ||
    /^p[fm]_/i.test(voice) ||
    /portug|brazil/i.test(voice)
  )
}

/** Vozes em português com as do Brasil primeiro. */
export function portugueseVoices(voices: string[]): string[] {
  const pt = voices.filter(isPortugueseVoice)
  const brazil = (voice: string) => /pt[-_]br|brazil|^p[fm]_/i.test(voice)
  return [...pt.filter(brazil), ...pt.filter((voice) => !brazil(voice))]
}

/** Nome curto da voz para a lista: tira o sufixo do modelo (`:MAI-Voice-2.1`) e prefixos longos. */
export function voiceLabel(voice: string): string {
  const base = voice.split(':')[0] ?? voice
  return base.replace(/^qwen-audio-[\d.]+-tts-[a-z]+-/i, '')
}

export interface SpeechProviderInfo {
  id: SpeechProviderId
  name: string
  available: boolean
  reason?: string
}
