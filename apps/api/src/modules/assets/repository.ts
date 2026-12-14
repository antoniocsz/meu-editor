import { randomUUID } from 'node:crypto'
import { NotFoundError } from '@saas/contracts'
import type { Asset, AssetCredit, AssetKind, AssetPatch } from '@saas/contracts'
import type { Db } from '../../storage'

const now = () => new Date().toISOString()
const parseTags = (value: string | null) => {
  try {
    return JSON.parse(value ?? '[]') as string[]
  } catch {
    return []
  }
}

const parseCredit = (value: string | null): AssetCredit | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as AssetCredit
  } catch {
    return null
  }
}

type AssetRow = {
  id: string
  content_id: string | null
  name: string
  kind: AssetKind
  mime: string
  size: number
  width: number | null
  height: number | null
  duration_seconds: number | null
  cost_usd: number | null
  credit_json?: string | null
  tags_json: string
  file_name: string
  created_at: string
  updated_at: string
}

const assetFrom = (row: AssetRow): Asset => ({
  id: row.id,
  contentId: row.content_id,
  name: row.name,
  kind: row.kind,
  mime: row.mime,
  size: row.size,
  width: row.width,
  height: row.height,
  durationSeconds: row.duration_seconds,
  costUsd: row.cost_usd,
  credit: parseCredit(row.credit_json ?? null),
  tags: parseTags(row.tags_json),
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

function assertContent(db: Db, contentId: string | null) {
  if (!contentId) return
  const row = db.prepare('SELECT 1 AS ok FROM contents WHERE id = ?').get(contentId)
  if (!row) throw new NotFoundError(`conteúdo não encontrado: ${contentId}`)
}

export function listAssets(
  db: Db,
  filters: {
    kind?: string
    tag?: string
    contentId?: string
    limit?: number
    offset?: number
  } = {}
): Asset[] {
  const where: string[] = []
  const params: Array<string | number> = []
  if (filters.kind) {
    where.push('kind = ?')
    params.push(filters.kind)
  }
  if (filters.contentId) {
    where.push('content_id = ?')
    params.push(filters.contentId)
  }
  if (filters.tag) {
    where.push('EXISTS (SELECT 1 FROM json_each(tags_json) WHERE value = ?)')
    params.push(filters.tag)
  }

  const limit = Math.min(100, Math.max(1, filters.limit ?? 100))
  const offset = Math.max(0, filters.offset ?? 0)
  const sql =
    `SELECT * FROM assets${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ` +
    'ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?'
  params.push(limit, offset)
  const rows = db.prepare(sql).all(...params) as AssetRow[]
  return rows.map(assetFrom)
}

export function getAsset(db: Db, id: string): Asset {
  const row = db.prepare('SELECT * FROM assets WHERE id = ?').get(id) as AssetRow | undefined
  if (!row) throw new NotFoundError(`asset não encontrado: ${id}`)
  return assetFrom(row)
}

export function getAssetFile(db: Db, id: string): string {
  const row = db.prepare('SELECT file_name FROM assets WHERE id = ?').get(id) as
    | { file_name: string }
    | undefined
  if (!row) throw new NotFoundError(`asset não encontrado: ${id}`)
  return row.file_name
}

export function createAsset(
  db: Db,
  input: {
    contentId?: string | null
    name: string
    kind: AssetKind
    mime: string
    size: number
    width?: number | null
    height?: number | null
    durationSeconds?: number | null
    costUsd?: number | null
    credit?: AssetCredit | null
    tags?: string[]
    fileName: string
  }
): Asset {
  assertContent(db, input.contentId ?? null)
  const id = randomUUID()
  const at = now()
  db.prepare(
    `INSERT INTO assets (id, content_id, name, kind, mime, size, width, height, duration_seconds, cost_usd, credit_json, tags_json, file_name, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    input.contentId ?? null,
    input.name,
    input.kind,
    input.mime,
    input.size,
    input.width ?? null,
    input.height ?? null,
    input.durationSeconds ?? null,
    input.costUsd ?? null,
    input.credit ? JSON.stringify(input.credit) : null,
    JSON.stringify(input.tags ?? []),
    input.fileName,
    at,
    at
  )
  return getAsset(db, id)
}

export function updateAsset(db: Db, id: string, input: AssetPatch): Asset {
  const current = getAsset(db, id)
  assertContent(db, input.contentId === undefined ? current.contentId : input.contentId)
  db.prepare(
    'UPDATE assets SET content_id = ?, name = ?, kind = ?, tags_json = ?, updated_at = ? WHERE id = ?'
  ).run(
    input.contentId === undefined ? current.contentId : input.contentId,
    input.name ?? current.name,
    input.kind ?? current.kind,
    JSON.stringify(input.tags ?? current.tags),
    now(),
    id
  )
  return getAsset(db, id)
}

export function deleteAsset(db: Db, id: string): string {
  const fileName = getAssetFile(db, id)
  const result = db.prepare('DELETE FROM assets WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`asset não encontrado: ${id}`)
  return fileName
}

export function inferKind(mime: string): AssetKind {
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  return 'document'
}
