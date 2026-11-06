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

export const VideoCaptionSchema = Type.Object(
  {
    id: Type.String(),
    text: Type.String(),
    start: Type.Number({ minimum: 0 }),
    end: Type.Number({ minimum: 0 })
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
    position: Type.Union(OVERLAY_POSITIONS.map((position) => Type.Literal(position)))
  },
  { additionalProperties: false }
)

export type VideoOverlay = Static<typeof VideoOverlaySchema>

export interface VideoProject {
  contentId: string
  clips: VideoClip[]
  captions: VideoCaption[]
  overlays: VideoOverlay[]
  audioAssetId: string | null
  audioVolume: number
  width: number
  height: number
  updatedAt: string
}

export const VideoProjectInputSchema = Type.Object(
  {
    clips: Type.Array(VideoClipSchema),
    captions: Type.Array(VideoCaptionSchema),
    overlays: Type.Array(VideoOverlaySchema),
    audioAssetId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
    audioVolume: Type.Optional(Type.Number({ minimum: 0, maximum: 2 })),
    width: Type.Optional(Type.Integer({ minimum: 64, maximum: 4096 })),
    height: Type.Optional(Type.Integer({ minimum: 64, maximum: 4096 }))
  },
  { additionalProperties: false }
)

export type VideoProjectInput = Static<typeof VideoProjectInputSchema>
