import { Type, type Static } from '@sinclair/typebox'
import { AVATAR_POSITIONS, AvatarDisplaySchema, DEFAULT_AVATAR_DISPLAY, type AvatarDisplay } from './lipsync'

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
    /** Quem fala: sem ele (ou `null`), o avatar principal da narração. */
    avatarId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
    start: Type.Number({ minimum: 0 }),
    duration: Type.Number({ minimum: 0 })
  },
  { additionalProperties: false }
)

export type NarrationLine = Static<typeof NarrationLineSchema>

export const NarrationSchema = Type.Object(
  {
    /** Avatar principal: dono das falas sem avatar próprio e da exibição em `display`. */
    avatarId: Type.Union([Type.String(), Type.Null()]),
    volume: Type.Number({ minimum: 0, maximum: 2 }),
    lines: Type.Array(NarrationLineSchema, { maxItems: 200 }),
    /** O avatar aparece falando no vídeo (precisa das bocas em Avatares). */
    display: Type.Optional(AvatarDisplaySchema),
    /**
     * Dinâmica entre os avatares (quem fala em destaque, pulinho, balanço). Sem o campo, liga
     * quando aparecem dois ou mais avatares.
     */
    motion: Type.Optional(Type.Boolean()),
    /** Exibição dos outros avatares que falam no vídeo (o principal fica em `display`). */
    cast: Type.Optional(
      Type.Array(
        Type.Object({ avatarId: Type.String(), display: AvatarDisplaySchema }, { additionalProperties: false }),
        { maxItems: 12 }
      )
    )
  },
  { additionalProperties: false }
)

export type Narration = Static<typeof NarrationSchema>

export const EMPTY_NARRATION: Narration = { avatarId: null, volume: 1, lines: [] }

/** Pausa entre uma fala e a seguinte quando o editor as coloca em sequência. */
export const NARRATION_GAP_SECONDS = 0.3

/** Fim da fala no vídeo (início + duração do áudio). */
export const lineEnd = (line: Pick<NarrationLine, 'start' | 'duration'>) => line.start + line.duration

/** Avatar que fala esta fala: o dela ou, sem um, o principal. */
export const speakerOf = (narration: Pick<Narration, 'avatarId'>, line: Pick<NarrationLine, 'avatarId'>) =>
  line.avatarId ?? narration.avatarId ?? null

/** Avatares que falam no vídeo, sem repetir: o principal primeiro, os outros na ordem das falas. */
export function narrationSpeakers(narration: Pick<Narration, 'avatarId' | 'lines'>): string[] {
  const ids = narration.avatarId ? [narration.avatarId] : []
  for (const line of narration.lines) {
    const id = speakerOf(narration, line)
    if (id && !ids.includes(id)) ids.push(id)
  }
  return ids
}

/**
 * Como cada avatar aparece: o principal pela `display`; os outros pelo `cast` ou, sem ajuste, com o
 * tamanho do principal num canto livre (o segundo do lado oposto ao do principal).
 */
export function displayFor(narration: Pick<Narration, 'avatarId' | 'lines' | 'display' | 'cast'>, avatarId: string): AvatarDisplay {
  const main = narration.display ?? { ...DEFAULT_AVATAR_DISPLAY, show: false }
  if (avatarId === narration.avatarId) return main
  const saved = narration.cast?.find((entry) => entry.avatarId === avatarId)
  if (saved) return saved.display
  const others = narrationSpeakers(narration).filter((id) => id !== narration.avatarId)
  // Cantos de baixo primeiro (esquerda, direita, centro), pulando o do principal.
  const free = AVATAR_POSITIONS.filter((position) => position !== main.position && position !== 'center')
  const index = Math.max(0, others.indexOf(avatarId))
  return { ...main, position: free[index % free.length] ?? 'bottom-left' }
}

/** Elenco que aparece no vídeo: cada avatar falante com a exibição dele, ligada. */
export function visibleCast(narration: Pick<Narration, 'avatarId' | 'lines' | 'display' | 'cast'>) {
  return narrationSpeakers(narration)
    .map((avatarId, index) => ({ avatarId, display: displayFor(narration, avatarId), phase: index }))
    .filter((entry) => entry.display.show)
}

/** Se o vídeo usa a dinâmica entre os avatares (o padrão é ligada com dois ou mais na tela). */
export function motionOn(narration: Pick<Narration, 'avatarId' | 'lines' | 'display' | 'cast' | 'motion'>): boolean {
  return narration.motion ?? visibleCast(narration).length > 1
}

/** Tira acentos e caixa, para casar "Tonho:" com o avatar "Tonho". */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/**
 * Fala de roteiro em diálogo ("Tonho: Oi, tudo bem?"): o avatar pelo nome antes dos dois-pontos
 * (inteiro ou a primeira palavra dele) e o texto sem o nome. Sem nome conhecido, `null`.
 */
export function splitSpeaker(
  text: string,
  avatars: ReadonlyArray<{ id: string; name: string }>
): { avatarId: string; text: string } | null {
  const match = /^\s*([^:\n]{1,40}?)\s*:\s*(\S[\s\S]*)$/.exec(text)
  if (!match) return null
  const name = fold(match[1]!.replace(/^[*_-]+|[*_]+$/g, ''))
  const found =
    avatars.find((avatar) => fold(avatar.name) === name) ??
    avatars.find((avatar) => fold(avatar.name).split(/\s+/)[0] === name)
  return found ? { avatarId: found.id, text: match[2]!.replace(/^[*_]+\s*/, '').trim() } : null
}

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
