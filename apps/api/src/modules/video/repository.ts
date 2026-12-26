import { randomUUID } from 'node:crypto'
import { DEFAULT_CAPTION_STYLE, EMPTY_NARRATION, NotFoundError } from '@saas/contracts'
import type { Narration, VideoProject, VideoProjectInput } from '@saas/contracts'
import type { Db } from '../../storage'

const now = () => new Date().toISOString()
const EMPTY_UPDATED_AT = '1970-01-01T00:00:00.000Z'

export interface TimelineIssue {
  field: string
  message: string
}

type AssetRow = { kind: string; duration_seconds: number | null }

function assetRow(db: Db, id: string): AssetRow | undefined {
  return db.prepare('SELECT kind, duration_seconds FROM assets WHERE id = ?').get(id) as
    | AssetRow
    | undefined
}

/** Validação compartilhada entre o PUT e o render (defesa em profundidade). */
export function validateVideoProject(db: Db, input: VideoProjectInput): TimelineIssue[] {
  const issues: TimelineIssue[] = []

  const uniqueIds = (items: Array<{ id: string }>, field: string, label: string) => {
    const seen = new Set<string>()
    items.forEach((item) => {
      if (seen.has(item.id)) issues.push({ field, message: `${label} com id duplicado: ${item.id}` })
      seen.add(item.id)
    })
  }

  uniqueIds(input.clips, 'clips', 'clipe')
  uniqueIds(input.captions, 'captions', 'legenda')
  uniqueIds(input.overlays, 'overlays', 'overlay')

  input.clips.forEach((clip, index) => {
    if (!(clip.trimEnd > clip.trimStart)) {
      issues.push({
        field: `clips[${index}].trimEnd`,
        message: `fim (${clip.trimEnd}s) deve ser maior que o início (${clip.trimStart}s)`
      })
    }
    const asset = assetRow(db, clip.assetId)
    if (!asset) {
      issues.push({ field: `clips[${index}].assetId`, message: `asset não encontrado: ${clip.assetId}` })
    } else if (asset.kind !== 'video') {
      issues.push({
        field: `clips[${index}].assetId`,
        message: `"${clip.name}" usa um asset do tipo ${asset.kind}; clipes exigem vídeo`
      })
    } else if (asset.duration_seconds !== null && clip.trimEnd > asset.duration_seconds + 0.05) {
      issues.push({
        field: `clips[${index}].trimEnd`,
        message: `fim (${clip.trimEnd}s) excede a duração do vídeo (${asset.duration_seconds}s)`
      })
    }
  })

  const timed = [
    ...input.captions.map((item, index) => ({ item, field: `captions[${index}]`, label: 'legenda' })),
    ...input.overlays.map((item, index) => ({ item, field: `overlays[${index}]`, label: 'overlay' }))
  ]
  timed.forEach(({ item, field, label }) => {
    if (!(item.end > item.start)) {
      issues.push({
        field: `${field}.end`,
        message: `fim da ${label} (${item.end}s) deve ser maior que o início (${item.start}s)`
      })
    }
  })

  const lines = input.narration?.lines ?? []
  uniqueIds(lines, 'narration.lines', 'fala')
  lines.forEach((line, index) => {
    if (!line.assetId) return
    const asset = assetRow(db, line.assetId)
    if (!asset) {
      issues.push({ field: `narration.lines[${index}].assetId`, message: `áudio da fala ${index + 1} não encontrado` })
    } else if (asset.kind !== 'audio') {
      issues.push({ field: `narration.lines[${index}].assetId`, message: `a fala ${index + 1} precisa de um áudio` })
    } else if (!(line.duration > 0)) {
      issues.push({ field: `narration.lines[${index}].duration`, message: `a fala ${index + 1} está sem duração` })
    }
  })

  if (input.audioAssetId) {
    const audio = assetRow(db, input.audioAssetId)
    if (!audio) {
      issues.push({ field: 'audioAssetId', message: `asset de áudio não encontrado: ${input.audioAssetId}` })
    } else if (audio.kind !== 'audio') {
      issues.push({ field: 'audioAssetId', message: `a faixa escolhida é ${audio.kind}; selecione um áudio` })
    }
  }

  return issues
}

function assertContent(db: Db, contentId: string) {
  const row = db.prepare('SELECT 1 AS ok FROM contents WHERE id = ?').get(contentId)
  if (!row) throw new NotFoundError(`conteúdo não encontrado: ${contentId}`)
}

type ProjectRow = { config_json: string; updated_at: string }

/** Avatar removido depois de salvar a timeline: as falas dele ficam, sem dono (vão para o principal). */
function narrationFrom(db: Db, value: Narration | undefined): Narration {
  if (!value) return EMPTY_NARRATION
  const known = new Map<string, boolean>()
  const exists = (id: string | null | undefined): id is string => {
    if (!id) return false
    if (!known.has(id)) known.set(id, Boolean(db.prepare('SELECT 1 AS ok FROM avatars WHERE id = ?').get(id)))
    return known.get(id) === true
  }
  const narration: Narration = {
    ...EMPTY_NARRATION,
    ...value,
    avatarId: exists(value.avatarId) ? value.avatarId : null,
    lines: value.lines.map((line) => {
      if (line.avatarId === undefined || exists(line.avatarId)) return line
      const orphan = { ...line }
      delete orphan.avatarId
      return orphan
    })
  }
  if (value.cast) narration.cast = value.cast.filter((entry) => exists(entry.avatarId))
  return narration
}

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
      captionStyle: DEFAULT_CAPTION_STYLE,
      audioAssetId: null,
      audioVolume: 1,
      narration: EMPTY_NARRATION,
      width: 1080,
      height: 1920,
      updatedAt: EMPTY_UPDATED_AT
    }
  }

  let config: Partial<VideoProject> = {}
  try {
    config = JSON.parse(row.config_json) as Partial<VideoProject>
  } catch {
    config = {}
  }
  return {
    contentId,
    clips: config.clips ?? [],
    captions: config.captions ?? [],
    overlays: config.overlays ?? [],
    captionStyle: config.captionStyle ?? DEFAULT_CAPTION_STYLE,
    audioAssetId: config.audioAssetId ?? null,
    audioVolume: config.audioVolume ?? 1,
    narration: narrationFrom(db, config.narration),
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
    captionStyle: input.captionStyle ?? DEFAULT_CAPTION_STYLE,
    audioAssetId: input.audioAssetId ?? null,
    audioVolume: input.audioVolume ?? 1,
    narration: input.narration ?? EMPTY_NARRATION,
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
