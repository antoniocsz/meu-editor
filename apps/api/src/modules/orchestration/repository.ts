import { randomUUID } from 'node:crypto'
import { NotFoundError } from '@saas/contracts'
import type { AgentModel, AgentRun } from '@saas/contracts'
import type { Db } from '../../storage'

type AgentRunRow = {
  id: string
  content_id: string | null
  skill: string
  model: AgentModel
  prompt: string
  output: string
  status: AgentRun['status']
  error: string | null
  created_at: string
}

const runFrom = (row: AgentRunRow): AgentRun => ({
  id: row.id,
  contentId: row.content_id,
  skill: row.skill,
  model: row.model,
  prompt: row.prompt,
  output: row.output,
  status: row.status,
  error: row.error,
  createdAt: row.created_at
})

export function listAgentRuns(db: Db, contentId?: string): AgentRun[] {
  const rows = contentId
    ? (db.prepare('SELECT * FROM agent_runs WHERE content_id = ? ORDER BY created_at DESC LIMIT 50').all(contentId) as AgentRunRow[])
    : (db.prepare('SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT 50').all() as AgentRunRow[])
  return rows.map(runFrom)
}

export function createAgentRun(
  db: Db,
  input: {
    contentId: string | null
    skill: string
    model: AgentModel
    prompt: string
    output: string
    status: AgentRun['status']
    error: string | null
  }
): AgentRun {
  if (input.contentId) {
    const content = db.prepare('SELECT 1 AS ok FROM contents WHERE id = ?').get(input.contentId)
    if (!content) throw new NotFoundError(`conteúdo não encontrado: ${input.contentId}`)
  }
  const id = randomUUID()
  const at = new Date().toISOString()
  db.prepare(
    `INSERT INTO agent_runs (id, content_id, skill, model, prompt, output, status, error, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    input.contentId,
    input.skill,
    input.model,
    input.prompt,
    input.output,
    input.status,
    input.error,
    at
  )
  return listAgentRuns(db, input.contentId ?? undefined).find((run) => run.id === id)!
}
