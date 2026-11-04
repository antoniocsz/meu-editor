import { randomUUID } from 'node:crypto'
import { NotFoundError } from '@saas/contracts'
import type { Scene, SceneInput, Script, ScriptInput } from '@saas/contracts'
import type { Db } from '../../storage'

const now = () => new Date().toISOString()

function assertContent(db: Db, contentId: string) {
  const row = db.prepare('SELECT 1 AS ok FROM contents WHERE id = ?').get(contentId)
  if (!row) throw new NotFoundError(`conteúdo não encontrado: ${contentId}`)
}

/* ------------------------------- scripts ------------------------------- */

type ScriptRow = {
  id: string
  content_id: string
  version: number
  hook: string
  body: string
  cta: string
  status: Script['status']
  created_at: string
  updated_at: string
}

const scriptFrom = (row: ScriptRow): Script => ({
  id: row.id,
  contentId: row.content_id,
  version: row.version,
  hook: row.hook,
  body: row.body,
  cta: row.cta,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

export function listScripts(db: Db, contentId: string): Script[] {
  return (
    db.prepare('SELECT * FROM scripts WHERE content_id = ? ORDER BY version DESC').all(contentId) as ScriptRow[]
  ).map(scriptFrom)
}

export function getScript(db: Db, id: string): Script {
  const row = db.prepare('SELECT * FROM scripts WHERE id = ?').get(id) as ScriptRow | undefined
  if (!row) throw new NotFoundError(`roteiro não encontrado: ${id}`)
  return scriptFrom(row)
}

export function createScript(db: Db, contentId: string, input: ScriptInput): Script {
  assertContent(db, contentId)
  const next = db
    .prepare('SELECT COALESCE(MAX(version), 0) + 1 AS v FROM scripts WHERE content_id = ?')
    .get(contentId) as { v: number }
  const id = randomUUID()
  const at = now()
  db.prepare(
    `INSERT INTO scripts (id, content_id, version, hook, body, cta, status, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    contentId,
    Number(next.v),
    input.hook ?? '',
    input.body ?? '',
    input.cta ?? '',
    input.status ?? 'draft',
    at,
    at
  )
  return getScript(db, id)
}

export function updateScript(db: Db, id: string, input: ScriptInput): Script {
  const current = getScript(db, id)
  db.prepare(
    'UPDATE scripts SET hook = ?, body = ?, cta = ?, status = ?, updated_at = ? WHERE id = ?'
  ).run(
    input.hook ?? current.hook,
    input.body ?? current.body,
    input.cta ?? current.cta,
    input.status ?? current.status,
    now(),
    id
  )
  return getScript(db, id)
}

export function deleteScript(db: Db, id: string): void {
  const result = db.prepare('DELETE FROM scripts WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`roteiro não encontrado: ${id}`)
}

/* ------------------------------- scenes ------------------------------- */

type SceneRow = {
  id: string
  content_id: string
  position: number
  title: string
  visual: string
  dialogue: string
  duration_seconds: number
  created_at: string
  updated_at: string
}

const sceneFrom = (row: SceneRow): Scene => ({
  id: row.id,
  contentId: row.content_id,
  position: row.position,
  title: row.title,
  visual: row.visual,
  dialogue: row.dialogue,
  durationSeconds: row.duration_seconds,
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

export function listScenes(db: Db, contentId: string): Scene[] {
  return (
    db.prepare('SELECT * FROM scenes WHERE content_id = ? ORDER BY position').all(contentId) as SceneRow[]
  ).map(sceneFrom)
}

export function getScene(db: Db, id: string): Scene {
  const row = db.prepare('SELECT * FROM scenes WHERE id = ?').get(id) as SceneRow | undefined
  if (!row) throw new NotFoundError(`cena não encontrada: ${id}`)
  return sceneFrom(row)
}

export function createScene(db: Db, contentId: string, input: SceneInput): Scene {
  assertContent(db, contentId)
  const next = db
    .prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM scenes WHERE content_id = ?')
    .get(contentId) as { p: number }
  const id = randomUUID()
  const at = now()
  db.prepare(
    `INSERT INTO scenes (id, content_id, position, title, visual, dialogue, duration_seconds, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    contentId,
    Number(next.p),
    input.title,
    input.visual ?? '',
    input.dialogue ?? '',
    input.durationSeconds ?? 0,
    at,
    at
  )
  return getScene(db, id)
}

export function updateScene(db: Db, id: string, input: Partial<SceneInput>): Scene {
  const current = getScene(db, id)
  db.prepare(
    'UPDATE scenes SET title = ?, visual = ?, dialogue = ?, duration_seconds = ?, updated_at = ? WHERE id = ?'
  ).run(
    input.title ?? current.title,
    input.visual === undefined ? current.visual : input.visual,
    input.dialogue === undefined ? current.dialogue : input.dialogue,
    input.durationSeconds === undefined ? current.durationSeconds : input.durationSeconds,
    now(),
    id
  )
  return getScene(db, id)
}

export function deleteScene(db: Db, id: string): void {
  const scene = getScene(db, id)
  const result = db.prepare('DELETE FROM scenes WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`cena não encontrada: ${id}`)
  db.prepare('UPDATE scenes SET position = position - 1 WHERE content_id = ? AND position > ?').run(
    scene.contentId,
    scene.position
  )
}

export function reorderScenes(db: Db, contentId: string, ids: string[]): Scene[] {
  const scenes = listScenes(db, contentId)
  const known = new Set(scenes.map((s) => s.id))
  if (ids.length !== scenes.length || ids.some((id) => !known.has(id))) {
    throw new Error('ordem inválida: envie todos os ids de cenas do conteúdo')
  }
  db.exec('BEGIN')
  try {
    ids.forEach((id, index) => {
      db.prepare('UPDATE scenes SET position = ?, updated_at = ? WHERE id = ?').run(index + 1, now(), id)
    })
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  return listScenes(db, contentId)
}
