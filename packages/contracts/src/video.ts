import { OVERLAY_ANIMATIONS } from './overlay-motion'
import { NarrationSchema, type Narration } from './narration'
import { Type, type Static } from '@sinclair/typebox'

export const VideoClipSchema = Type.Object(
  {
    id: Type.String(),
    assetId: Type.String(),
    name: Type.String(),
    trimStart: Type.Number({ minimum: 0 }),
    trimEnd: Type.Number({ minimum: 0 }),
    volume: Type.Optional(Type.Number({ minimum: 0, maximum: 2, default: 1 }))
  },
  { additionalProperties: false }
)

/** Clipe da timeline. `volume` é opcional: o schema aplica 1 quando omitido. */
export type VideoClip = Static<typeof VideoClipSchema>

export const VideoCaptionWordSchema = Type.Object(
  {
    text: Type.String(),
    start: Type.Number({ minimum: 0 }),
    end: Type.Number({ minimum: 0 })
  },
  { additionalProperties: false }
)

/** Palavra com tempo, vinda da transcrição (segundos no vídeo final). */
export type VideoCaptionWord = Static<typeof VideoCaptionWordSchema>

export const VideoCaptionSchema = Type.Object(
  {
    id: Type.String(),
    text: Type.String(),
    start: Type.Number({ minimum: 0 }),
    end: Type.Number({ minimum: 0 }),
    /** Tempo de cada palavra (legendas geradas). Sem ele, o tempo é distribuído pelo texto. */
    words: Type.Optional(Type.Array(VideoCaptionWordSchema, { maxItems: 200 }))
  },
  { additionalProperties: false }
)

export type VideoCaption = Static<typeof VideoCaptionSchema>

const OVERLAY_POSITIONS = ['top', 'center', 'bottom'] as const

export type OverlayPosition = (typeof OVERLAY_POSITIONS)[number]

export const VideoOverlaySchema = Type.Object(
  {
    id: Type.String(),
    text: Type.String(),
    start: Type.Number({ minimum: 0 }),
    end: Type.Number({ minimum: 0 }),
    position: Type.Union(OVERLAY_POSITIONS.map((position) => Type.Literal(position))),
    /** Entrada e saída animadas (ver `overlay-motion.ts`); sem o campo, aparece e some seco. */
    animation: Type.Optional(Type.Union(OVERLAY_ANIMATIONS.map((animation) => Type.Literal(animation))))
  },
  { additionalProperties: false }
)

export type VideoOverlay = Static<typeof VideoOverlaySchema>

/**
 * Estilo das legendas do vídeo:
 * - `box`: frase em branco sobre caixa escura (o padrão de sempre);
 * - `highlight`: frase inteira com contorno e a palavra falada na cor de destaque (estilo Reels);
 * - `word`: só a palavra falada, grande, na cor de destaque.
 */
export const CAPTION_PRESETS = ['box', 'highlight', 'word'] as const

export type CaptionPreset = (typeof CAPTION_PRESETS)[number]

export const CaptionStyleSchema = Type.Object(
  {
    preset: Type.Union(CAPTION_PRESETS.map((preset) => Type.Literal(preset))),
    color: Type.String({ pattern: '^#[0-9a-fA-F]{6}$' })
  },
  { additionalProperties: false }
)

export type CaptionStyle = Static<typeof CaptionStyleSchema>

export const DEFAULT_CAPTION_STYLE: CaptionStyle = { preset: 'box', color: '#F5B23D' }

export interface VideoProject {
  contentId: string
  clips: VideoClip[]
  captions: VideoCaption[]
  overlays: VideoOverlay[]
  captionStyle: CaptionStyle
  audioAssetId: string | null
  audioVolume: number
  /** Falas com a voz do avatar (faixa "Voz"). */
  narration: Narration
  width: number
  height: number
  updatedAt: string
}

export const VideoProjectInputSchema = Type.Object(
  {
    clips: Type.Array(VideoClipSchema),
    captions: Type.Array(VideoCaptionSchema),
    overlays: Type.Array(VideoOverlaySchema),
    captionStyle: Type.Optional(CaptionStyleSchema),
    audioAssetId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
    audioVolume: Type.Optional(Type.Number({ minimum: 0, maximum: 2 })),
    narration: Type.Optional(NarrationSchema),
    width: Type.Optional(Type.Integer({ minimum: 64, maximum: 4096 })),
    height: Type.Optional(Type.Integer({ minimum: 64, maximum: 4096 }))
  },
  { additionalProperties: false }
)

export type VideoProjectInput = Static<typeof VideoProjectInputSchema>
