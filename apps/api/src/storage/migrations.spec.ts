import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS, openDb, runMigrations, type Migration } from './db'

const versions = (db: DatabaseSync) =>
  (
    db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as Array<{
      version: number
    }>
  ).map((row) => row.version)

describe('migrações', () => {
  it('aplica a versão inicial e não reaplica em um banco já migrado', () => {
    const db = openDb(':memory:')
    expect(versions(db)).toEqual([1])
    expect(runMigrations(db)).toBe(0)
    expect(versions(db)).toEqual([1])
  })

  it('registra a versão em banco legado que já tinha as tabelas', () => {
    const db = new DatabaseSync(':memory:')
    db.exec('CREATE TABLE brands (id TEXT PRIMARY KEY, name TEXT NOT NULL)')
    expect(runMigrations(db)).toBe(1)
    expect(versions(db)).toEqual([1])
  })

  it('faz rollback e não registra versão quando uma migração falha', () => {
    const db = openDb(':memory:')
    const failing: Migration = {
      version: 2,
      name: 'falha-proposital',
      up: (database) => {
        database.exec('CREATE TABLE tmp_migration (id TEXT)')
        throw new Error('boom')
      }
    }

    expect(() => runMigrations(db, [...MIGRATIONS, failing])).toThrow('boom')
    expect(versions(db)).toEqual([1])
    expect(
      db.prepare("SELECT name FROM sqlite_master WHERE name = 'tmp_migration'").get()
    ).toBeUndefined()
  })
})
