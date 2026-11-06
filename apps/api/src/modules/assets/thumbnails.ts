import { randomUUID } from 'node:crypto'
import { NotFoundError, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from '@saas/contracts'
import type { Thumbnail, ThumbnailConfig, ThumbnailInput } from '@saas/contracts'
import type { Db } from '../../storage'

const now = () => new Date().toISOString()

type ThumbnailRow = {
  id: string
  content_id: string
  name: string
  width: number
  height: number
  config_json: string
  created_at: string
  updated_at: string
}

const parseConfig = (value: string): ThumbnailConfig => {
  try {
    return JSON.parse(value) as ThumbnailConfig
  } catch {
    return {}
  }
}

const thumbnailFrom = (row: ThumbnailRow): Thumbnail => ({
  id: row.id,
  contentId: row.content_id,
  name: row.name,
  width: row.width,
  height: row.height,
  config: parseConfig(row.config_json),
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

function assertContent(db: Db, contentId: string) {
  const row = db.prepare('SELECT 1 AS ok FROM contents WHERE id = ?').get(contentId)
  if (!row) throw new NotFoundError(`conteúdo não encontrado: ${contentId}`)
}

export function listThumbnails(db: Db, contentId: string): Thumbnail[] {
  return (
    db.prepare('SELECT * FROM thumbnails WHERE content_id = ? ORDER BY created_at DESC').all(contentId) as ThumbnailRow[]
  ).map(thumbnailFrom)
}

export function getThumbnail(db: Db, id: string): Thumbnail {
  const row = db.prepare('SELECT * FROM thumbnails WHERE id = ?').get(id) as ThumbnailRow | undefined
  if (!row) throw new NotFoundError(`thumbnail não encontrado: ${id}`)
  return thumbnailFrom(row)
}

export function createThumbnail(db: Db, contentId: string, input: ThumbnailInput): Thumbnail {
  assertContent(db, contentId)
  const id = randomUUID()
  const at = now()
  db.prepare(
    `INSERT INTO thumbnails (id, content_id, name, width, height, config_json, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(
    id,
    contentId,
    input.name ?? 'Thumbnail',
    input.width ?? THUMBNAIL_WIDTH,
    input.height ?? THUMBNAIL_HEIGHT,
    JSON.stringify(input.config ?? {}),
    at,
    at
  )
  return getThumbnail(db, id)
}

export function updateThumbnail(db: Db, id: string, input: ThumbnailInput): Thumbnail {
  const current = getThumbnail(db, id)
  db.prepare(
    'UPDATE thumbnails SET name = ?, width = ?, height = ?, config_json = ?, updated_at = ? WHERE id = ?'
  ).run(
    input.name ?? current.name,
    input.width ?? current.width,
    input.height ?? current.height,
    JSON.stringify(input.config ?? current.config),
    now(),
    id
  )
  return getThumbnail(db, id)
}

export function deleteThumbnail(db: Db, id: string): void {
  const result = db.prepare('DELETE FROM thumbnails WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`thumbnail não encontrado: ${id}`)
}
