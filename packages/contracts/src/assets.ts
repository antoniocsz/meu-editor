import type { AssetCredit } from './openverse'
import { Type, type Static } from '@sinclair/typebox'

export const ASSET_KINDS = ['image', 'video', 'audio', 'thumbnail', 'document'] as const

export type AssetKind = (typeof ASSET_KINDS)[number]

export interface Asset {
  id: string
  contentId: string | null
  name: string
  kind: AssetKind
  mime: string
  size: number
  width: number | null
  height: number | null
  durationSeconds: number | null
  /** Custo da geração no provider, em USD; `null` quando o provider não informa. */
  costUsd: number | null
  /** Autoria e licença (arquivos importados do Openverse); ausente nos arquivos próprios. */
  credit?: AssetCredit | null
  tags: string[]
  createdAt: string
  updatedAt: string
}

export const AssetPatchSchema = Type.Object(
  {
    name: Type.Optional(Type.String({ minLength: 1 })),
    contentId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
    kind: Type.Optional(Type.Union(ASSET_KINDS.map((kind) => Type.Literal(kind)))),
    tags: Type.Optional(Type.Array(Type.String()))
  },
  { additionalProperties: false, minProperties: 1 }
)

export type AssetPatch = Static<typeof AssetPatchSchema>
