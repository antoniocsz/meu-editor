import net from 'node:net'
import {
  licenseLabel,
  type AssetCredit,
  type OpenverseKind,
  type OpenverseResult,
  type OpenverseSearchResult
} from '@saas/contracts'

export const OPENVERSE_API = 'https://api.openverse.org/v1'
/** Identificação genérica do app (sem dados de quem usa). */
const USER_AGENT = 'meu-editor/1.0 (editor de video local)'
export const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024
const MAX_REDIRECTS = 5

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

const endpoint = (kind: OpenverseKind) => (kind === 'image' ? 'images' : 'audio')

type RawItem = {
  id: string
  title?: string | null
  url?: string | null
  creator?: string | null
  creator_url?: string | null
  license?: string | null
  license_version?: string | null
  license_url?: string | null
  foreign_landing_url?: string | null
  attribution?: string | null
  provider?: string | null
  source?: string | null
  width?: number | null
  height?: number | null
  duration?: number | null
  mature?: boolean
}

const clean = (value: string | null | undefined) => {
  const text = value?.replace(/\s+/g, ' ').trim()
  return text ? text : null
}

function toResult(kind: OpenverseKind, item: RawItem): OpenverseResult {
  return {
    id: item.id,
    kind,
    title: clean(item.title) ?? 'Sem título',
    creator: clean(item.creator),
    license: item.license ?? 'unknown',
    licenseVersion: clean(item.license_version),
    landingUrl: clean(item.foreign_landing_url),
    provider: clean(item.source ?? item.provider),
    width: item.width ?? null,
    height: item.height ?? null,
    // O Openverse dá a duração do áudio em milissegundos.
    durationSeconds: typeof item.duration === 'number' ? Math.round(item.duration / 1000) : null
  }
}

export function creditFrom(item: RawItem): AssetCredit {
  const result = toResult('image', item)
  const license = licenseLabel(result.license, result.licenseVersion)
  return {
    source: 'openverse',
    sourceId: item.id,
    title: result.title,
    creator: result.creator,
    creatorUrl: clean(item.creator_url),
    license: result.license,
    licenseVersion: result.licenseVersion,
    licenseUrl: clean(item.license_url),
    landingUrl: result.landingUrl,
    attribution:
      clean(item.attribution) ??
      `"${result.title}"${result.creator ? ` por ${result.creator}` : ''}, licença ${license}`,
    provider: result.provider
  }
}

async function getJson<T>(fetcher: FetchLike, url: string, timeoutMs = 15_000): Promise<T> {
  const res = await fetcher(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (res.status === 429) throw new OpenverseError('O Openverse limitou as buscas por agora. Tente de novo em um minuto.', 429)
  if (res.status === 404) throw new OpenverseError('Esse arquivo não está mais no Openverse.', 404)
  if (!res.ok) throw new OpenverseError(`O Openverse respondeu ${res.status}.`, 502)
  return (await res.json()) as T
}

export class OpenverseError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

export interface SearchOptions {
  kind: OpenverseKind
  query: string
  page: number
  /** Só licenças que permitem uso comercial e modificação (o caso de quem edita vídeo). */
  commercial: boolean
}

export async function searchOpenverse(fetcher: FetchLike, options: SearchOptions): Promise<OpenverseSearchResult> {
  const params = new URLSearchParams({
    q: options.query,
    page: String(options.page),
    page_size: '20',
    mature: 'false'
  })
  if (options.commercial) params.set('license_type', 'commercial,modification')
  const data = await getJson<{ result_count: number; page_count: number; page: number; results: RawItem[] }>(
    fetcher,
    `${OPENVERSE_API}/${endpoint(options.kind)}/?${params}`
  )
  return {
    results: data.results.filter((item) => !item.mature).map((item) => toResult(options.kind, item)),
    total: data.result_count,
    page: data.page,
    pageCount: data.page_count
  }
}

export async function openverseDetail(fetcher: FetchLike, kind: OpenverseKind, id: string): Promise<RawItem> {
  return getJson<RawItem>(fetcher, `${OPENVERSE_API}/${endpoint(kind)}/${id}/`)
}

export const thumbnailUrl = (kind: OpenverseKind, id: string) => `${OPENVERSE_API}/${endpoint(kind)}/${id}/thumb/`

/** Endereço que não deve ser baixado: protocolo estranho, máquina local ou rede privada. */
export function isBlockedUrl(raw: string): boolean {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return true
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return true
  if (url.username || url.password) return true
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true
  const version = net.isIP(host)
  if (version === 4) {
    const [a, b] = host.split('.').map(Number) as [number, number]
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    )
  }
  if (version === 6) {
    return host === '::' || host === '::1' || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith('::ffff:')
  }
  return false
}

/** Baixa um arquivo público seguindo redirecionamentos só para endereços permitidos. */
export async function downloadPublicFile(
  fetcher: FetchLike,
  url: string,
  { maxBytes = MAX_DOWNLOAD_BYTES, timeoutMs = 60_000 } = {}
): Promise<Buffer> {
  const signal = AbortSignal.timeout(timeoutMs)
  let current = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (isBlockedUrl(current)) throw new OpenverseError('O endereço do arquivo não é permitido.', 422)
    const res = await fetcher(current, { headers: { 'user-agent': USER_AGENT }, redirect: 'manual', signal })
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      if (!location) throw new OpenverseError('O site do arquivo redirecionou sem destino.', 502)
      current = new URL(location, current).toString()
      continue
    }
    if (!res.ok || !res.body) throw new OpenverseError(`O site do arquivo respondeu ${res.status}.`, 502)
    const declared = Number(res.headers.get('content-length') ?? 0)
    if (declared > maxBytes) throw new OpenverseError('Arquivo grande demais (máximo 50 MB).', 413)
    const chunks: Buffer[] = []
    let total = 0
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      total += chunk.byteLength
      if (total > maxBytes) throw new OpenverseError('Arquivo grande demais (máximo 50 MB).', 413)
      chunks.push(Buffer.from(chunk))
    }
    return Buffer.concat(chunks)
  }
  throw new OpenverseError('Redirecionamentos demais ao baixar o arquivo.', 502)
}
