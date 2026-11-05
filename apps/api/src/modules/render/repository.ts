import { randomUUID } from 'node:crypto'
import { NotFoundError } from '@saas/contracts'
import type { RenderFormat, RenderJob } from '@saas/contracts'
import type { Db } from '../../storage'

type JobRow = {
  id: string
  content_id: string
  format: RenderFormat
  status: RenderJob['status']
  output_path: string | null
  error: string | null
  created_at: string
  updated_at: string
}

const jobFrom = (row: JobRow): RenderJob => ({
  id: row.id,
  contentId: row.content_id,
  format: row.format,
  status: row.status,
  outputPath: row.output_path,
  error: row.error,
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

export function createRenderJob(db: Db, contentId: string, format: RenderFormat): RenderJob {
  const content = db.prepare('SELECT 1 AS ok FROM contents WHERE id = ?').get(contentId)
  if (!content) throw new NotFoundError(`conteúdo não encontrado: ${contentId}`)
  const id = randomUUID()
  const at = new Date().toISOString()
  db.prepare(
    'INSERT INTO render_jobs (id, content_id, format, status, created_at, updated_at) VALUES (?,?,?,?,?,?)'
  ).run(id, contentId, format, 'queued', at, at)
  return getRenderJob(db, id)
}

export function updateRenderJob(
  db: Db,
  id: string,
  patch: Partial<Pick<RenderJob, 'status' | 'outputPath' | 'error'>>
): RenderJob {
  const current = getRenderJob(db, id)
  db.prepare('UPDATE render_jobs SET status = ?, output_path = ?, error = ?, updated_at = ? WHERE id = ?').run(
    patch.status ?? current.status,
    patch.outputPath === undefined ? current.outputPath : patch.outputPath,
    patch.error === undefined ? current.error : patch.error,
    new Date().toISOString(),
    id
  )
  return getRenderJob(db, id)
}

export function getRenderJob(db: Db, id: string): RenderJob {
  const row = db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(id) as JobRow | undefined
  if (!row) throw new NotFoundError(`render não encontrado: ${id}`)
  return jobFrom(row)
}

export function listRenderJobs(db: Db, contentId?: string): RenderJob[] {
  const rows = contentId
    ? (db.prepare('SELECT * FROM render_jobs WHERE content_id = ? ORDER BY created_at DESC').all(contentId) as JobRow[])
    : (db.prepare('SELECT * FROM render_jobs ORDER BY created_at DESC').all() as JobRow[])
  return rows.map(jobFrom)
}

/** Job ainda na fila/rodando para o mesmo conteúdo e formato (deduplicação). */
export function findActiveRenderJob(
  db: Db,
  contentId: string,
  format: RenderFormat
): RenderJob | null {
  const row = db
    .prepare(
      "SELECT * FROM render_jobs WHERE content_id = ? AND format = ? AND status IN ('queued','running') ORDER BY created_at DESC LIMIT 1"
    )
    .get(contentId, format) as JobRow | undefined
  return row ? jobFrom(row) : null
}

/** No boot, jobs que ficaram abertos não têm processo dono: falham de forma explícita. */
export function recoverInterruptedJobs(db: Db): number {
  const result = db
    .prepare(
      "UPDATE render_jobs SET status = 'error', error = ?, updated_at = ? WHERE status IN ('queued','running')"
    )
    .run('interrompido por reinício do servidor', new Date().toISOString())
  return Number(result.changes)
}
