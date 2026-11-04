import { randomUUID } from 'node:crypto'
import { NotFoundError } from '@saas/contracts'
import type { VideoProject, VideoProjectInput } from '@saas/contracts'
import type { Db } from '../../storage'

const now = () => new Date().toISOString()

function assertContent(db: Db, contentId: string) {
  const row = db.prepare('SELECT 1 AS ok FROM contents WHERE id = ?').get(contentId)
  if (!row) throw new NotFoundError(`conteúdo não encontrado: ${contentId}`)
}

type ProjectRow = { config_json: string; updated_at: string }

export function getVideoProject(db: Db, contentId: string): VideoProject {
  assertContent(db, contentId)
  const row = db.prepare('SELECT config_json, updated_at FROM video_projects WHERE content_id = ?').get(contentId) as
    | ProjectRow
    | undefined

  if (!row) {
    return {
      contentId,
      clips: [],
      captions: [],
      overlays: [],
      audioAssetId: null,
      audioVolume: 1,
      width: 1080,
      height: 1920,
      updatedAt: now()
    }
  }

  const config = JSON.parse(row.config_json) as Partial<VideoProject>
  return {
    contentId,
    clips: config.clips ?? [],
    captions: config.captions ?? [],
    overlays: config.overlays ?? [],
    audioAssetId: config.audioAssetId ?? null,
    audioVolume: config.audioVolume ?? 1,
    width: config.width ?? 1080,
    height: config.height ?? 1920,
    updatedAt: row.updated_at
  }
}

export function saveVideoProject(db: Db, contentId: string, input: VideoProjectInput): VideoProject {
  assertContent(db, contentId)
  const config = {
    clips: input.clips,
    captions: input.captions,
    overlays: input.overlays,
    audioAssetId: input.audioAssetId ?? null,
    audioVolume: input.audioVolume ?? 1,
    width: input.width ?? 1080,
    height: input.height ?? 1920
  }
  const at = now()
  const existing = db.prepare('SELECT id FROM video_projects WHERE content_id = ?').get(contentId) as
    | { id: string }
    | undefined

  if (existing) {
    db.prepare('UPDATE video_projects SET config_json = ?, updated_at = ? WHERE content_id = ?').run(
      JSON.stringify(config),
      at,
      contentId
    )
  } else {
    db.prepare(
      'INSERT INTO video_projects (id, content_id, config_json, updated_at) VALUES (?,?,?,?)'
    ).run(randomUUID(), contentId, JSON.stringify(config), at)
  }
  return getVideoProject(db, contentId)
}
