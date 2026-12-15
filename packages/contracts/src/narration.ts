import { Type, type Static } from '@sinclair/typebox'
import { AvatarDisplaySchema } from './lipsync'

/**
 * Uma fala do vídeo: o texto do roteiro e o áudio dela (gravado pelo criador ou gerado com a
 * voz clonada do avatar). `start` é o tempo no vídeo final; `duration`, a do áudio.
 */
export const NarrationLineSchema = Type.Object(
  {
    id: Type.String(),
    text: Type.String({ maxLength: 2000 }),
    /** Áudio WAV da fala na Biblioteca; `null` enquanto a fala não foi gravada nem gerada. */
    assetId: Type.Union([Type.String(), Type.Null()]),
    /** Texto que estava na fala quando o áudio foi feito: se mudar, o áudio está desatualizado. */
    spokenText: Type.Optional(Type.String({ maxLength: 2000 })),
    source: Type.Optional(Type.Union([Type.Literal('recorded'), Type.Literal('cloned')])),
    start: Type.Number({ minimum: 0 }),
    duration: Type.Number({ minimum: 0 })
  },
  { additionalProperties: false }
)

export type NarrationLine = Static<typeof NarrationLineSchema>

export const NarrationSchema = Type.Object(
  {
    /** Avatar dono da voz (e, na fase do bonequinho, da imagem que fala). */
    avatarId: Type.Union([Type.String(), Type.Null()]),
    volume: Type.Number({ minimum: 0, maximum: 2 }),
    lines: Type.Array(NarrationLineSchema, { maxItems: 200 }),
    /** O avatar aparece falando no vídeo (precisa das bocas em Avatares). */
    display: Type.Optional(AvatarDisplaySchema)
  },
  { additionalProperties: false }
)

export type Narration = Static<typeof NarrationSchema>

export const EMPTY_NARRATION: Narration = { avatarId: null, volume: 1, lines: [] }

/** Pausa entre uma fala e a seguinte quando o editor as coloca em sequência. */
export const NARRATION_GAP_SECONDS = 0.3

/** Fim da fala no vídeo (início + duração do áudio). */
export const lineEnd = (line: Pick<NarrationLine, 'start' | 'duration'>) => line.start + line.duration

/** Falas com áudio, uma depois da outra a partir de `from`, sem mexer nas sem áudio. */
export function sequenceLines(lines: NarrationLine[], from = 0): NarrationLine[] {
  let cursor = from
  return lines.map((line) => {
    if (!line.assetId || line.duration <= 0) return line
    const placed = { ...line, start: Number(cursor.toFixed(3)) }
    cursor = lineEnd(placed) + NARRATION_GAP_SECONDS
    return placed
  })
}

export const SpeakRequestSchema = Type.Object(
  { text: Type.String({ minLength: 1, maxLength: 2000 }) },
  { additionalProperties: false }
)
export type SpeakRequest = Static<typeof SpeakRequestSchema>

/** Áudio pronto de uma fala (gerada ou gravada). */
export interface SpeechResult {
  assetId: string
  durationSeconds: number
}

export interface SpeechProviderInfo {
  id: 'elevenlabs'
  name: string
  available: boolean
  reason?: string
}
