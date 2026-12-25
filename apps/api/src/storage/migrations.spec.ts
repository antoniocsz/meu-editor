import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS, openDb, runMigrations, type Migration } from './db'

const versions = (db: DatabaseSync) =>
  (
    db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as Array<{
      version: number
    }>
  ).map((row) => row.version)

const foreignKeys = (db: DatabaseSync) =>
  (db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys

const count = (db: DatabaseSync, table: string) =>
  (db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get() as { total: number }).total

const notNull = (db: DatabaseSync, table: string, column: string) => {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
    name: string
    notnull: number
  }>
  return rows.find((row) => row.name === column)?.notnull
}

const columnType = (db: DatabaseSync, table: string, column: string) => {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
    name: string
    type: string
  }>
  return rows.find((row) => row.name === column)?.type
}

const onDelete = (db: DatabaseSync, table: string, column: string) => {
  const rows = db.prepare(`PRAGMA foreign_key_list(${table})`).all() as Array<{
    from: string
    on_delete: string
  }>
  return rows.find((row) => row.from === column)?.on_delete
}

const at = '2026-11-05T00:00:00.000Z'

/** Banco no formato v1 populado: marca → produto → campanha → conteúdo → roteiro. */
function populatedV1() {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  runMigrations(
    db,
    MIGRATIONS.filter((migration) => migration.version === 1)
  )

  db.prepare(
    `INSERT INTO brands (id, name, colors_json, fonts_json, tone, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?)`
  ).run('brand-1', 'Marca', '[]', '[]', null, at, at)
  db.prepare(
    `INSERT INTO products (id, brand_id, name, description, created_at, updated_at)
     VALUES (?,?,?,?,?,?)`
  ).run('product-1', 'brand-1', 'Produto', null, at, at)
  db.prepare(
    'INSERT INTO campaigns (id, product_id, name, created_at, updated_at) VALUES (?,?,?,?,?)'
  ).run('campaign-1', 'product-1', 'Campanha', at, at)
  db.prepare(
    `INSERT INTO contents (id, campaign_id, title, format, created_at, updated_at)
     VALUES (?,?,?,?,?,?)`
  ).run('content-1', 'campaign-1', 'Vídeo', 'video', at, at)
  db.prepare(
    `INSERT INTO scripts (id, content_id, version, created_at, updated_at)
     VALUES (?,?,?,?,?)`
  ).run('script-1', 'content-1', 1, at, at)

  return db
}

describe('migrações', () => {
  it('aplica as versões 1 a 10 e não reaplica em um banco já migrado', () => {
    const db = openDb(':memory:')
    expect(versions(db)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(runMigrations(db)).toBe(0)
    expect(versions(db)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(foreignKeys(db)).toBe(1)
  })

  it('registra as versões em banco legado que já tinha as tabelas', () => {
    const db = new DatabaseSync(':memory:')
    db.exec('CREATE TABLE brands (id TEXT PRIMARY KEY, name TEXT NOT NULL)')
    expect(runMigrations(db)).toBe(10)
    expect(versions(db)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('faz rollback e não registra versão quando uma migração falha', () => {
    const db = openDb(':memory:')
    const failing: Migration = {
      version: 11,
      name: 'falha-proposital',
      up: (database) => {
        database.exec('CREATE TABLE tmp_migration (id TEXT)')
        throw new Error('boom')
      }
    }

    expect(() => runMigrations(db, [...MIGRATIONS, failing])).toThrow('boom')
    expect(versions(db)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(foreignKeys(db)).toBe(1)
    expect(
      db.prepare("SELECT name FROM sqlite_master WHERE name = 'tmp_migration'").get()
    ).toBeUndefined()
  })

  it('adiciona cost_usd em banco v2 populado preservando os assets', () => {
    const db = new DatabaseSync(':memory:')
    db.exec('PRAGMA foreign_keys = ON')
    runMigrations(
      db,
      MIGRATIONS.filter((migration) => migration.version <= 2)
    )
    db.prepare(
      `INSERT INTO assets
        (id, content_id, name, kind, mime, size, width, height, duration_seconds, tags_json,
          file_name, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      'asset-1',
      null,
      'Capa',
      'image',
      'image/png',
      128,
      640,
      360,
      null,
      '[]',
      'capa.png',
      at,
      at
    )
    expect(columnType(db, 'assets', 'cost_usd')).toBeUndefined()

    expect(runMigrations(db)).toBe(8)
    expect(versions(db)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(columnType(db, 'assets', 'cost_usd')).toBe('REAL')
    expect(columnType(db, 'assets', 'credit_json')).toBe('TEXT')
    expect(columnType(db, 'avatars', 'image_asset_id')).toBe('TEXT')
    expect(columnType(db, 'avatars', 'voice_clone_json')).toBe('TEXT')
    expect(columnType(db, 'avatars', 'mouths_json')).toBe('TEXT')
    expect(columnType(db, 'avatars', 'blink_asset_id')).toBe('TEXT')
    expect(count(db, 'assets')).toBe(1)
    expect(db.prepare('SELECT name, cost_usd FROM assets WHERE id = ?').get('asset-1')).toEqual({
      name: 'Capa',
      cost_usd: null
    })

    db.prepare('UPDATE assets SET cost_usd = ? WHERE id = ?').run(0.013, 'asset-1')
    expect(db.prepare('SELECT cost_usd FROM assets WHERE id = ?').get('asset-1')).toEqual({
      cost_usd: 0.013
    })
  })

  it('migra banco v1 populado preservando contagens e vínculos', () => {
    const db = populatedV1()

    expect(runMigrations(db)).toBe(9)
    expect(versions(db)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(foreignKeys(db)).toBe(1)

    expect(count(db, 'brands')).toBe(1)
    expect(count(db, 'products')).toBe(1)
    expect(count(db, 'campaigns')).toBe(1)
    expect(count(db, 'contents')).toBe(1)
    expect(count(db, 'scripts')).toBe(1)

    expect(
      db.prepare('SELECT brand_id FROM products WHERE id = ?').get('product-1')
    ).toEqual({ brand_id: 'brand-1' })
    expect(
      db.prepare('SELECT product_id FROM campaigns WHERE id = ?').get('campaign-1')
    ).toEqual({ product_id: 'product-1' })
    expect(
      db.prepare('SELECT campaign_id FROM contents WHERE id = ?').get('content-1')
    ).toEqual({ campaign_id: 'campaign-1' })

    expect(notNull(db, 'products', 'brand_id')).toBe(0)
    expect(notNull(db, 'campaigns', 'product_id')).toBe(0)
    expect(notNull(db, 'contents', 'campaign_id')).toBe(0)
    expect(onDelete(db, 'products', 'brand_id')).toBe('SET NULL')
    expect(onDelete(db, 'campaigns', 'product_id')).toBe('SET NULL')
    expect(onDelete(db, 'contents', 'campaign_id')).toBe('SET NULL')
    expect(db.prepare('SELECT name FROM brands WHERE id = ?').get('brand-1')).toEqual({
      name: 'Marca'
    })

    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'")
      .all() as Array<{ name: string }>
    expect(indexes.map((row) => row.name)).toEqual(
      expect.arrayContaining(['idx_products_brand', 'idx_campaigns_product', 'idx_contents_campaign'])
    )
  })

  it('desvincula a cadeia ao remover marca, produto e campanha', () => {
    const db = populatedV1()
    runMigrations(db)

    db.prepare('DELETE FROM brands WHERE id = ?').run('brand-1')
    expect(db.prepare('SELECT brand_id FROM products WHERE id = ?').get('product-1')).toEqual({
      brand_id: null
    })
    expect(count(db, 'products')).toBe(1)

    db.prepare('DELETE FROM products WHERE id = ?').run('product-1')
    expect(
      db.prepare('SELECT product_id FROM campaigns WHERE id = ?').get('campaign-1')
    ).toEqual({ product_id: null })
    expect(count(db, 'campaigns')).toBe(1)

    db.prepare('DELETE FROM campaigns WHERE id = ?').run('campaign-1')
    expect(
      db.prepare('SELECT campaign_id FROM contents WHERE id = ?').get('content-1')
    ).toEqual({ campaign_id: null })
    expect(count(db, 'contents')).toBe(1)
    expect(count(db, 'scripts')).toBe(1)
  })
})
