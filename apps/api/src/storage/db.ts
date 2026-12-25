import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export type Db = DatabaseSync

export function dataRoot() {
  return process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(process.cwd(), 'data')
}

export function assetsRoot() {
  return path.join(dataRoot(), 'assets')
}

export function defaultDbPath() {
  return path.join(dataRoot(), 'meu-editor.db')
}

export function ensureDataDirs() {
  fs.mkdirSync(assetsRoot(), { recursive: true })
}

export function openDb(dbPath: string = defaultDbPath()): Db {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
    ensureDataDirs()
  }
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  runMigrations(db)
  return db
}

export interface Migration {
  version: number
  name: string
  up: (db: Db) => void
}

const INITIAL_SCHEMA = `
    CREATE TABLE IF NOT EXISTS brands (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      colors_json TEXT NOT NULL DEFAULT '[]',
      fonts_json TEXT NOT NULL DEFAULT '[]',
      tone TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);

    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      objective TEXT,
      audience TEXT,
      start_date TEXT,
      end_date TEXT,
      channels_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'planned',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_campaigns_product ON campaigns(product_id);

    CREATE TABLE IF NOT EXISTS contents (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      format TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_contents_campaign ON contents(campaign_id);

    CREATE TABLE IF NOT EXISTS scripts (
      id TEXT PRIMARY KEY,
      content_id TEXT NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      hook TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      cta TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(content_id, version)
    );
    CREATE INDEX IF NOT EXISTS idx_scripts_content ON scripts(content_id);

    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      content_id TEXT NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      title TEXT NOT NULL,
      visual TEXT NOT NULL DEFAULT '',
      dialogue TEXT NOT NULL DEFAULT '',
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_scenes_content ON scenes(content_id, position);

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      content_id TEXT REFERENCES contents(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      width INTEGER,
      height INTEGER,
      duration_seconds INTEGER,
      tags_json TEXT NOT NULL DEFAULT '[]',
      file_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_assets_content ON assets(content_id);

    CREATE TABLE IF NOT EXISTS thumbnails (
      id TEXT PRIMARY KEY,
      content_id TEXT NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      config_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_thumbnails_content ON thumbnails(content_id);

    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      content_id TEXT REFERENCES contents(id) ON DELETE SET NULL,
      skill TEXT NOT NULL,
      model TEXT NOT NULL,
      prompt TEXT NOT NULL,
      output TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      error TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_agent_runs_content ON agent_runs(content_id);

    CREATE TABLE IF NOT EXISTS video_projects (
      id TEXT PRIMARY KEY,
      content_id TEXT NOT NULL UNIQUE REFERENCES contents(id) ON DELETE CASCADE,
      config_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS render_jobs (
      id TEXT PRIMARY KEY,
      content_id TEXT NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
      format TEXT NOT NULL,
      status TEXT NOT NULL,
      output_path TEXT,
      error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_render_jobs_content ON render_jobs(content_id);
`

/**
 * SQLite não altera constraints in-place: as três tabelas são reconstruídas
 * (CREATE → INSERT ... SELECT → DROP → RENAME) para aceitar referências nulas
 * e trocar `CASCADE` por `SET NULL`. O conteúdo sobrevive à remoção do contexto.
 */
const OPTIONAL_HIERARCHY = `
    CREATE TABLE products_v2 (
      id TEXT PRIMARY KEY,
      brand_id TEXT REFERENCES brands(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO products_v2 (id, brand_id, name, description, created_at, updated_at)
      SELECT id, brand_id, name, description, created_at, updated_at FROM products;
    DROP TABLE products;
    ALTER TABLE products_v2 RENAME TO products;
    CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);

    CREATE TABLE campaigns_v2 (
      id TEXT PRIMARY KEY,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      objective TEXT,
      audience TEXT,
      start_date TEXT,
      end_date TEXT,
      channels_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'planned',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO campaigns_v2
      (id, product_id, name, objective, audience, start_date, end_date, channels_json, status,
        created_at, updated_at)
      SELECT id, product_id, name, objective, audience, start_date, end_date, channels_json,
        status, created_at, updated_at FROM campaigns;
    DROP TABLE campaigns;
    ALTER TABLE campaigns_v2 RENAME TO campaigns;
    CREATE INDEX IF NOT EXISTS idx_campaigns_product ON campaigns(product_id);

    CREATE TABLE contents_v2 (
      id TEXT PRIMARY KEY,
      campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      format TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO contents_v2 (id, campaign_id, title, format, status, created_at, updated_at)
      SELECT id, campaign_id, title, format, status, created_at, updated_at FROM contents;
    DROP TABLE contents;
    ALTER TABLE contents_v2 RENAME TO contents;
    CREATE INDEX IF NOT EXISTS idx_contents_campaign ON contents(campaign_id);
`

/**
 * `ALTER TABLE ... ADD COLUMN` não reconstrói a tabela: os assets existentes são
 * preservados e a coluna nasce nula (custo desconhecido).
 */
const ASSET_COST = `
    ALTER TABLE assets ADD COLUMN cost_usd REAL;
`

/** Autoria e licença de arquivos de terceiros (Openverse), em JSON; nula nos arquivos próprios. */
const ASSET_CREDIT = `
    ALTER TABLE assets ADD COLUMN credit_json TEXT;
`

/**
 * Avatares reutilizáveis. As amostras de voz são assets de áudio: apagar o arquivo na Biblioteca
 * tira a amostra do avatar (CASCADE) e apagar a imagem só deixa o avatar sem imagem (SET NULL).
 */
const AVATARS = `
    CREATE TABLE IF NOT EXISTS avatars (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      image_asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS avatar_voice_samples (
      avatar_id TEXT NOT NULL REFERENCES avatars(id) ON DELETE CASCADE,
      asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      PRIMARY KEY (avatar_id, asset_id)
    );
`

/** Voz clonada do avatar no serviço de fala (id da voz e quais amostras foram usadas). */
const AVATAR_VOICE_CLONE = `
    ALTER TABLE avatars ADD COLUMN voice_clone_json TEXT;
`

/** Imagens das bocas do avatar (formato do Rhubarb → asset), em JSON. */
const AVATAR_MOUTHS = `
    ALTER TABLE avatars ADD COLUMN mouths_json TEXT;
`

/** Serviço, modelo e voz das falas do avatar (ElevenLabs ou OpenRouter), em JSON. */
const AVATAR_VOICE = `
    ALTER TABLE avatars ADD COLUMN voice_json TEXT;
`

/** Texto lido em cada gravação da voz (vai junto na clonagem). */
const AVATAR_SAMPLE_TRANSCRIPT = `
    ALTER TABLE avatar_voice_samples ADD COLUMN transcript TEXT;
`

/** Imagem do avatar de olhos fechados, para piscar no vídeo. */
const AVATAR_BLINK = `
    ALTER TABLE avatars ADD COLUMN blink_asset_id TEXT;
`

/** Versões aplicadas em ordem; `IF NOT EXISTS` torna v1 segura em bancos antigos. */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial-schema',
    up: (db) => db.exec(INITIAL_SCHEMA)
  },
  {
    version: 2,
    name: 'optional-hierarchy',
    up: (db) => db.exec(OPTIONAL_HIERARCHY)
  },
  {
    version: 3,
    name: 'asset-cost',
    up: (db) => db.exec(ASSET_COST)
  },
  {
    version: 4,
    name: 'asset-credit',
    up: (db) => db.exec(ASSET_CREDIT)
  },
  {
    version: 5,
    name: 'avatars',
    up: (db) => db.exec(AVATARS)
  },
  {
    version: 6,
    name: 'avatar-voice-clone',
    up: (db) => db.exec(AVATAR_VOICE_CLONE)
  },
  {
    version: 7,
    name: 'avatar-mouths',
    up: (db) => db.exec(AVATAR_MOUTHS)
  },
  {
    version: 8,
    name: 'avatar-voice',
    up: (db) => db.exec(AVATAR_VOICE)
  },
  {
    version: 9,
    name: 'avatar-sample-transcript',
    up: (db) => db.exec(AVATAR_SAMPLE_TRANSCRIPT)
  },
  {
    version: 10,
    name: 'avatar-blink',
    up: (db) => db.exec(AVATAR_BLINK)
  }
]

const MIGRATION_TABLE = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )
`

function foreignKeysEnabled(db: Db): boolean {
  const row = db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number } | undefined
  return row?.foreign_keys === 1
}

export function runMigrations(db: Db, migrations: Migration[] = MIGRATIONS): number {
  db.exec(MIGRATION_TABLE)
  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>).map(
      (row) => row.version
    )
  )

  let count = 0
  for (const migration of [...migrations].sort((a, b) => a.version - b.version)) {
    if (applied.has(migration.version)) continue
    // FK precisa estar desligada antes do BEGIN: DROP TABLE com enforcement
    // dispararia os `ON DELETE` das tabelas filhas. PRAGMA é no-op em transação.
    const restoreForeignKeys = foreignKeysEnabled(db)
    if (restoreForeignKeys) db.exec('PRAGMA foreign_keys = OFF')
    db.exec('BEGIN')
    try {
      migration.up(db)
      db.prepare(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?,?,?)'
      ).run(migration.version, migration.name, new Date().toISOString())
      db.exec('COMMIT')
      count++
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    } finally {
      if (restoreForeignKeys) db.exec('PRAGMA foreign_keys = ON')
    }
  }
  return count
}
