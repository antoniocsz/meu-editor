import { randomUUID } from 'node:crypto'
import { DomainError, NotFoundError } from '@saas/contracts'
import { DEFAULT_AVATAR_VOICE, MOUTH_SHAPES, SPEECH_PROVIDERS } from '@saas/contracts'
import type { Avatar, AvatarPatch, AvatarVoice, MouthShape, VoiceSample } from '@saas/contracts'
import type { Db } from '../../storage'

const now = () => new Date().toISOString()

type AvatarRow = {
  id: string
  name: string
  image_asset_id: string | null
  voice_clone_json?: string | null
  mouths_json?: string | null
  voice_json?: string | null
  blink_asset_id?: string | null
  created_at: string
  updated_at: string
}

type SampleRow = {
  avatar_id: string
  asset_id: string
  name: string
  duration_seconds: number | null
  transcript: string | null
  created_at: string
}

/** Voz clonada guardada no banco. `samplesKey` identifica as amostras usadas na clonagem. */
export interface StoredVoiceClone {
  provider: 'elevenlabs'
  voiceId: string
  samplesKey: string
  createdAt: string
}

export const samplesKey = (samples: VoiceSample[]) =>
  samples
    .map((sample) => sample.assetId)
    .sort()
    .join(',')

function parseClone(value: string | null | undefined): StoredVoiceClone | null {
  if (!value) return null
  try {
    return JSON.parse(value) as StoredVoiceClone
  } catch {
    return null
  }
}

export function getVoiceClone(db: Db, avatarId: string): StoredVoiceClone | null {
  const row = db.prepare('SELECT voice_clone_json FROM avatars WHERE id = ?').get(avatarId) as
    | { voice_clone_json: string | null }
    | undefined
  return parseClone(row?.voice_clone_json)
}

export function setVoiceClone(db: Db, avatarId: string, clone: StoredVoiceClone | null) {
  db.prepare('UPDATE avatars SET voice_clone_json = ? WHERE id = ?').run(
    clone ? JSON.stringify(clone) : null,
    avatarId
  )
}

/** Erro de entrada que a rota devolve como 400 (ex.: imagem que não é imagem). */
export class AvatarInputError extends DomainError {}

function samplesFor(db: Db, ids: string[]): Map<string, VoiceSample[]> {
  const byAvatar = new Map<string, VoiceSample[]>(ids.map((id) => [id, []]))
  if (ids.length === 0) return byAvatar
  const rows = db
    .prepare(
      `SELECT s.avatar_id, s.asset_id, a.name, a.duration_seconds, s.transcript, a.created_at
         FROM avatar_voice_samples s JOIN assets a ON a.id = s.asset_id
        WHERE s.avatar_id IN (${ids.map(() => '?').join(',')})
        ORDER BY s.position, a.created_at`
    )
    .all(...ids) as SampleRow[]
  for (const row of rows) {
    byAvatar.get(row.avatar_id)?.push({
      assetId: row.asset_id,
      name: row.name,
      durationSeconds: row.duration_seconds,
      transcript: row.transcript,
      createdAt: row.created_at
    })
  }
  return byAvatar
}

type Mouths = Partial<Record<MouthShape, string>>

function parseMouths(value: string | null | undefined): Mouths {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>
    const mouths: Mouths = {}
    for (const shape of MOUTH_SHAPES) {
      const id = parsed[shape]
      if (typeof id === 'string' && id) mouths[shape] = id
    }
    return mouths
  } catch {
    return {}
  }
}

/** Voz das falas guardada no banco; sem nada (avatar antigo) fala pela ElevenLabs, como antes. */
function parseVoice(value: string | null | undefined): AvatarVoice {
  if (!value) return { ...DEFAULT_AVATAR_VOICE }
  try {
    const parsed = JSON.parse(value) as Partial<AvatarVoice>
    if (!parsed.provider || !(SPEECH_PROVIDERS as readonly string[]).includes(parsed.provider)) {
      return { ...DEFAULT_AVATAR_VOICE }
    }
    if (parsed.provider === 'elevenlabs') return { ...DEFAULT_AVATAR_VOICE }
    return {
      provider: parsed.provider,
      model: typeof parsed.model === 'string' && parsed.model ? parsed.model : null,
      voice: typeof parsed.voice === 'string' && parsed.voice ? parsed.voice : null,
      style: typeof parsed.style === 'string' && parsed.style.trim() ? parsed.style.trim() : null
    }
  } catch {
    return { ...DEFAULT_AVATAR_VOICE }
  }
}

const assetExists = (db: Db, id: string) => Boolean(db.prepare('SELECT 1 AS ok FROM assets WHERE id = ?').get(id))

/** Bocas cujas imagens ainda existem (a imagem pode ter sido apagada na Biblioteca). */
function existingMouths(db: Db, mouths: Mouths): Mouths {
  const out: Mouths = {}
  for (const [shape, id] of Object.entries(mouths) as Array<[MouthShape, string]>) {
    if (assetExists(db, id)) out[shape] = id
  }
  return out
}

function avatarFrom(db: Db, row: AvatarRow, voiceSamples: VoiceSample[]): Avatar {
  const total = voiceSamples.reduce((sum, sample) => sum + (sample.durationSeconds ?? 0), 0)
  const clone = parseClone(row.voice_clone_json)
  return {
    id: row.id,
    name: row.name,
    imageAssetId: row.image_asset_id,
    voiceSamples,
    voiceSeconds: Number(total.toFixed(2)),
    voiceClone: clone
      ? { provider: clone.provider, createdAt: clone.createdAt, upToDate: clone.samplesKey === samplesKey(voiceSamples) }
      : null,
    mouths: existingMouths(db, parseMouths(row.mouths_json)),
    blinkAssetId: row.blink_asset_id && assetExists(db, row.blink_asset_id) ? row.blink_asset_id : null,
    voice: parseVoice(row.voice_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function listAvatars(db: Db): Avatar[] {
  const rows = db.prepare('SELECT * FROM avatars ORDER BY created_at, id').all() as AvatarRow[]
  const samples = samplesFor(
    db,
    rows.map((row) => row.id)
  )
  return rows.map((row) => avatarFrom(db, row, samples.get(row.id) ?? []))
}

export function getAvatar(db: Db, id: string): Avatar {
  const row = db.prepare('SELECT * FROM avatars WHERE id = ?').get(id) as AvatarRow | undefined
  if (!row) throw new NotFoundError(`avatar não encontrado: ${id}`)
  return avatarFrom(db, row, samplesFor(db, [id]).get(id) ?? [])
}

function assertImage(db: Db, assetId: string | null) {
  if (!assetId) return
  const row = db.prepare('SELECT mime FROM assets WHERE id = ?').get(assetId) as
    | { mime: string }
    | undefined
  if (!row) throw new NotFoundError(`asset não encontrado: ${assetId}`)
  if (!row.mime.startsWith('image/')) throw new AvatarInputError('a imagem do avatar precisa ser uma imagem')
}

export function createAvatar(db: Db, name: string): Avatar {
  const id = randomUUID()
  const at = now()
  db.prepare('INSERT INTO avatars (id, name, image_asset_id, created_at, updated_at) VALUES (?,?,?,?,?)').run(
    id,
    name.trim(),
    null,
    at,
    at
  )
  return getAvatar(db, id)
}

export function updateAvatar(db: Db, id: string, patch: AvatarPatch): Avatar {
  const current = getAvatar(db, id)
  const imageAssetId = patch.imageAssetId === undefined ? current.imageAssetId : patch.imageAssetId
  assertImage(db, imageAssetId)
  const blinkAssetId = patch.blinkAssetId === undefined ? current.blinkAssetId : patch.blinkAssetId
  assertImage(db, blinkAssetId)
  const name = patch.name?.trim() || current.name
  const mouths: Mouths = { ...current.mouths }
  for (const [shape, assetId] of Object.entries(patch.mouths ?? {}) as Array<[MouthShape, string | null | undefined]>) {
    if (assetId === undefined) continue
    if (assetId === null) {
      delete mouths[shape]
      continue
    }
    assertImage(db, assetId)
    mouths[shape] = assetId
  }
  const voice: AvatarVoice =
    patch.voice === undefined
      ? current.voice
      : patch.voice.provider === 'elevenlabs'
        ? { ...DEFAULT_AVATAR_VOICE }
        : {
          provider: patch.voice.provider,
          model: patch.voice.model?.trim() || null,
          voice: patch.voice.voice?.trim() || null,
          style: patch.voice.style?.trim() || null
        }
  if (voice.provider === 'openrouter' && !voice.model) {
    throw new AvatarInputError('escolha o modelo de fala do OpenRouter')
  }
  db.prepare(
    'UPDATE avatars SET name = ?, image_asset_id = ?, mouths_json = ?, blink_asset_id = ?, voice_json = ?, updated_at = ? WHERE id = ?'
  ).run(
    name,
    imageAssetId,
    JSON.stringify(mouths),
    blinkAssetId,
    JSON.stringify(voice),
    now(),
    id
  )
  return getAvatar(db, id)
}

/** Remove o avatar; as gravações e a imagem continuam na Biblioteca. */
export function deleteAvatar(db: Db, id: string) {
  const result = db.prepare('DELETE FROM avatars WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`avatar não encontrado: ${id}`)
}

export function addVoiceSample(db: Db, avatarId: string, assetId: string, transcript: string | null = null) {
  const row = db
    .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM avatar_voice_samples WHERE avatar_id = ?')
    .get(avatarId) as { next: number }
  db.prepare('INSERT INTO avatar_voice_samples (avatar_id, asset_id, position, transcript) VALUES (?,?,?,?)').run(
    avatarId,
    assetId,
    row.next,
    transcript
  )
  db.prepare('UPDATE avatars SET updated_at = ? WHERE id = ?').run(now(), avatarId)
}

export function hasVoiceSample(db: Db, avatarId: string, assetId: string) {
  return Boolean(
    db.prepare('SELECT 1 AS ok FROM avatar_voice_samples WHERE avatar_id = ? AND asset_id = ?').get(avatarId, assetId)
  )
}
