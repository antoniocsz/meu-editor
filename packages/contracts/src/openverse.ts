import { Type, type Static } from '@sinclair/typebox'

/** Openverse (openverse.org): busca de imagens e áudios com licença aberta (Creative Commons). */
export const OPENVERSE_KINDS = ['image', 'audio'] as const

export type OpenverseKind = (typeof OPENVERSE_KINDS)[number]

/** Autoria e licença de um arquivo de terceiros, guardadas no asset. */
export interface AssetCredit {
  /** De onde veio: busca do Openverse ou estilo do DiceBear (avatares). */
  source: 'openverse' | 'dicebear'
  sourceId: string
  title: string
  creator: string | null
  creatorUrl: string | null
  /** Código da licença no Openverse: `by`, `by-sa`, `cc0`, `pdm`… */
  license: string
  licenseVersion: string | null
  licenseUrl: string | null
  /** Página original do arquivo (Flickr, Wikimedia, Jamendo…). */
  landingUrl: string | null
  /** Texto de atribuição pronto para colar na descrição do vídeo. */
  attribution: string
  provider: string | null
}

export interface OpenverseResult {
  id: string
  kind: OpenverseKind
  title: string
  creator: string | null
  license: string
  licenseVersion: string | null
  landingUrl: string | null
  provider: string | null
  width: number | null
  height: number | null
  durationSeconds: number | null
}

export interface OpenverseSearchResult {
  results: OpenverseResult[]
  total: number
  page: number
  pageCount: number
}

const UUID = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'

export const OpenverseImportSchema = Type.Object(
  {
    kind: Type.Union(OPENVERSE_KINDS.map((kind) => Type.Literal(kind))),
    id: Type.String({ pattern: UUID }),
    contentId: Type.Optional(Type.Union([Type.String(), Type.Null()]))
  },
  { additionalProperties: false }
)

export type OpenverseImport = Static<typeof OpenverseImportSchema>

export const OPENVERSE_ID_PATTERN = new RegExp(UUID)

/** `by-sa` + `2.0` → "CC BY-SA 2.0"; `cc0` → "CC0"; `pdm` → "Domínio público". */
export function licenseLabel(license: string, version?: string | null): string {
  const code = license.toLowerCase()
  if (code === 'cc0') return 'CC0'
  if (code === 'pdm') return 'Domínio público'
  if (code === 'free') return 'Uso livre'
  if (code.startsWith('sampling')) return `CC ${code.toUpperCase()}${version ? ` ${version}` : ''}`
  return `CC ${code.toUpperCase()}${version ? ` ${version}` : ''}`
}
