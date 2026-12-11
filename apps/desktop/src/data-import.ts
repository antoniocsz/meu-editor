import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const DB_FILE = 'meu-editor.db'

/** Arquivos do SQLite: vão pelo `VACUUM INTO`, não por cópia de arquivo. */
const DB_FILES = new Set([DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`])

export interface DataSummary {
  contents: number
  assets: number
}

/** Pasta de dados válida: tem o banco do Meu Editor. */
export function isDataDir(dir: string) {
  return fs.existsSync(path.join(dir, DB_FILE))
}

/** Quantas edições e arquivos há na pasta; `null` se não houver banco ou ele não abrir. */
export function summarize(dir: string): DataSummary | null {
  if (!isDataDir(dir)) return null
  let db: DatabaseSync | null = null
  try {
    db = new DatabaseSync(path.join(dir, DB_FILE), { readOnly: true })
    const count = (table: string) =>
      Number((db?.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number } | undefined)?.n ?? 0)
    return { contents: count('contents'), assets: count('assets') }
  } catch {
    return null
  } finally {
    db?.close()
  }
}

function timestamp() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

/** Aspas simples do SQL: o caminho entra como literal no `VACUUM INTO`. */
const sqlString = (text: string) => `'${text.replace(/'/g, "''")}'`

/**
 * Troca os dados de `target` pelos de `source`. A origem só é lida: o banco sai por `VACUUM INTO`
 * (cópia consistente mesmo com WAL) e as pastas (assets, exports…) são copiadas. Os dados atuais
 * vão para `<target>-backup-<data-hora>`; se algo falhar, a cópia parcial sai e o backup volta.
 * Chame com a API parada.
 */
export function importDataDir(source: string, target: string): { backupDir: string | null } {
  const from = path.resolve(source)
  const to = path.resolve(target)
  if (!isDataDir(from)) throw new Error(`A pasta não tem o arquivo ${DB_FILE}.`)
  if (from === to) throw new Error('Esta já é a pasta de dados do app.')
  if (to.startsWith(`${from}${path.sep}`) || from.startsWith(`${to}${path.sep}`)) {
    throw new Error('A pasta escolhida não pode estar dentro da pasta de dados do app (nem o contrário).')
  }

  const backupDir = fs.existsSync(to) ? `${to}-backup-${timestamp()}` : null
  if (backupDir) fs.renameSync(to, backupDir)

  try {
    fs.mkdirSync(to, { recursive: true })

    const sourceDb = new DatabaseSync(path.join(from, DB_FILE), { readOnly: true })
    try {
      sourceDb.exec(`VACUUM INTO ${sqlString(path.join(to, DB_FILE))}`)
    } finally {
      sourceDb.close()
    }

    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      if (DB_FILES.has(entry.name)) continue
      fs.cpSync(path.join(from, entry.name), path.join(to, entry.name), { recursive: true })
    }

    // Renders antigos guardam o caminho absoluto do MP4: passam a apontar para a cópia.
    const db = new DatabaseSync(path.join(to, DB_FILE))
    try {
      db.prepare(
        `UPDATE render_jobs SET output_path = ? || substr(output_path, ?)
         WHERE output_path IS NOT NULL AND lower(substr(output_path, 1, ?)) = lower(?)`
      ).run(to, from.length + 1, from.length, from)
    } finally {
      db.close()
    }
    return { backupDir }
  } catch (err) {
    fs.rmSync(to, { recursive: true, force: true })
    if (backupDir) fs.renameSync(backupDir, to)
    throw err
  }
}
