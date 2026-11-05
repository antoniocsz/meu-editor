import { randomUUID } from 'node:crypto'
import { NotFoundError } from '@saas/contracts'
import type {
  Brand,
  BrandInput,
  Campaign,
  CampaignInput,
  Content,
  ContentInput,
  Product,
  ProductInput
} from '@saas/contracts'
import type { Db } from '../../storage'

const now = () => new Date().toISOString()
const json = (value: unknown) => JSON.stringify(value ?? [])
const parseArray = (value: string | null) => {
  try {
    return JSON.parse(value ?? '[]') as string[]
  } catch {
    return []
  }
}

/* ------------------------------- brands ------------------------------- */

type BrandRow = {
  id: string
  name: string
  colors_json: string
  fonts_json: string
  tone: string | null
  created_at: string
  updated_at: string
}

const brandFrom = (row: BrandRow): Brand => ({
  id: row.id,
  name: row.name,
  colors: parseArray(row.colors_json),
  fonts: parseArray(row.fonts_json),
  tone: row.tone,
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

export function listBrands(db: Db): Brand[] {
  return (db.prepare('SELECT * FROM brands ORDER BY name').all() as BrandRow[]).map(brandFrom)
}

export function getBrand(db: Db, id: string): Brand {
  const row = db.prepare('SELECT * FROM brands WHERE id = ?').get(id) as BrandRow | undefined
  if (!row) throw new NotFoundError(`marca não encontrada: ${id}`)
  return brandFrom(row)
}

export function createBrand(db: Db, input: BrandInput): Brand {
  const id = randomUUID()
  const at = now()
  db.prepare(
    'INSERT INTO brands (id, name, colors_json, fonts_json, tone, created_at, updated_at) VALUES (?,?,?,?,?,?,?)'
  ).run(id, input.name, json(input.colors), json(input.fonts), input.tone ?? null, at, at)
  return getBrand(db, id)
}

export function updateBrand(db: Db, id: string, input: Partial<BrandInput>): Brand {
  const current = getBrand(db, id)
  const at = now()
  db.prepare(
    'UPDATE brands SET name = ?, colors_json = ?, fonts_json = ?, tone = ?, updated_at = ? WHERE id = ?'
  ).run(
    input.name ?? current.name,
    json(input.colors ?? current.colors),
    json(input.fonts ?? current.fonts),
    input.tone === undefined ? current.tone : input.tone,
    at,
    id
  )
  return getBrand(db, id)
}

export function deleteBrand(db: Db, id: string): void {
  const result = db.prepare('DELETE FROM brands WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`marca não encontrada: ${id}`)
}

/* ------------------------------- products ------------------------------- */

type ProductRow = {
  id: string
  brand_id: string | null
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

const productFrom = (row: ProductRow): Product => ({
  id: row.id,
  brandId: row.brand_id,
  name: row.name,
  description: row.description,
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

export function listProducts(db: Db, brandId?: string): Product[] {
  const rows = brandId
    ? (db.prepare('SELECT * FROM products WHERE brand_id = ? ORDER BY name').all(brandId) as ProductRow[])
    : (db.prepare('SELECT * FROM products ORDER BY name').all() as ProductRow[])
  return rows.map(productFrom)
}

export function getProduct(db: Db, id: string): Product {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as ProductRow | undefined
  if (!row) throw new NotFoundError(`produto não encontrado: ${id}`)
  return productFrom(row)
}

export function createProduct(db: Db, input: ProductInput): Product {
  const id = randomUUID()
  const at = now()
  db.prepare(
    'INSERT INTO products (id, brand_id, name, description, created_at, updated_at) VALUES (?,?,?,?,?,?)'
  ).run(id, input.brandId ?? null, input.name, input.description ?? null, at, at)
  return getProduct(db, id)
}

export function updateProduct(db: Db, id: string, input: Partial<ProductInput>): Product {
  const current = getProduct(db, id)
  db.prepare(
    'UPDATE products SET brand_id = ?, name = ?, description = ?, updated_at = ? WHERE id = ?'
  ).run(
    input.brandId === undefined ? current.brandId : input.brandId,
    input.name ?? current.name,
    input.description === undefined ? current.description : input.description,
    now(),
    id
  )
  return getProduct(db, id)
}

export function deleteProduct(db: Db, id: string): void {
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`produto não encontrado: ${id}`)
}

/* ------------------------------- campaigns ------------------------------- */

type CampaignRow = {
  id: string
  product_id: string | null
  name: string
  objective: string | null
  audience: string | null
  start_date: string | null
  end_date: string | null
  channels_json: string
  status: Campaign['status']
  created_at: string
  updated_at: string
}

const campaignFrom = (row: CampaignRow): Campaign => ({
  id: row.id,
  productId: row.product_id,
  name: row.name,
  objective: row.objective,
  audience: row.audience,
  startDate: row.start_date,
  endDate: row.end_date,
  channels: parseArray(row.channels_json),
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

export function listCampaigns(db: Db, productId?: string): Campaign[] {
  const rows = productId
    ? (db.prepare('SELECT * FROM campaigns WHERE product_id = ? ORDER BY created_at DESC').all(productId) as CampaignRow[])
    : (db.prepare('SELECT * FROM campaigns ORDER BY created_at DESC').all() as CampaignRow[])
  return rows.map(campaignFrom)
}

export function getCampaign(db: Db, id: string): Campaign {
  const row = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id) as CampaignRow | undefined
  if (!row) throw new NotFoundError(`campanha não encontrada: ${id}`)
  return campaignFrom(row)
}

export function createCampaign(db: Db, input: CampaignInput): Campaign {
  const id = randomUUID()
  const at = now()
  db.prepare(
    `INSERT INTO campaigns
      (id, product_id, name, objective, audience, start_date, end_date, channels_json, status, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    input.productId ?? null,
    input.name,
    input.objective ?? null,
    input.audience ?? null,
    input.startDate ?? null,
    input.endDate ?? null,
    json(input.channels),
    input.status ?? 'planned',
    at,
    at
  )
  return getCampaign(db, id)
}

export function updateCampaign(db: Db, id: string, input: Partial<CampaignInput>): Campaign {
  const current = getCampaign(db, id)
  db.prepare(
    `UPDATE campaigns SET product_id = ?, name = ?, objective = ?, audience = ?, start_date = ?,
      end_date = ?, channels_json = ?, status = ?, updated_at = ? WHERE id = ?`
  ).run(
    input.productId === undefined ? current.productId : input.productId,
    input.name ?? current.name,
    input.objective === undefined ? current.objective : input.objective,
    input.audience === undefined ? current.audience : input.audience,
    input.startDate === undefined ? current.startDate : input.startDate,
    input.endDate === undefined ? current.endDate : input.endDate,
    json(input.channels ?? current.channels),
    input.status ?? current.status,
    now(),
    id
  )
  return getCampaign(db, id)
}

export function deleteCampaign(db: Db, id: string): void {
  const result = db.prepare('DELETE FROM campaigns WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`campanha não encontrada: ${id}`)
}

/* ------------------------------- contents ------------------------------- */

type ContentRow = {
  id: string
  campaign_id: string | null
  title: string
  format: Content['format']
  status: Content['status']
  created_at: string
  updated_at: string
}

const contentFrom = (row: ContentRow): Content => ({
  id: row.id,
  campaignId: row.campaign_id,
  title: row.title,
  format: row.format,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

export function listContents(db: Db, campaignId?: string): Content[] {
  const rows = campaignId
    ? (db.prepare('SELECT * FROM contents WHERE campaign_id = ? ORDER BY created_at DESC').all(campaignId) as ContentRow[])
    : (db.prepare('SELECT * FROM contents ORDER BY created_at DESC').all() as ContentRow[])
  return rows.map(contentFrom)
}

export function getContent(db: Db, id: string): Content {
  const row = db.prepare('SELECT * FROM contents WHERE id = ?').get(id) as ContentRow | undefined
  if (!row) throw new NotFoundError(`conteúdo não encontrado: ${id}`)
  return contentFrom(row)
}

export function createContent(db: Db, input: ContentInput): Content {
  const id = randomUUID()
  const at = now()
  db.prepare(
    'INSERT INTO contents (id, campaign_id, title, format, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)'
  ).run(id, input.campaignId ?? null, input.title, input.format, input.status ?? 'draft', at, at)
  return getContent(db, id)
}

export function updateContent(db: Db, id: string, input: Partial<ContentInput>): Content {
  const current = getContent(db, id)
  db.prepare(
    'UPDATE contents SET campaign_id = ?, title = ?, format = ?, status = ?, updated_at = ? WHERE id = ?'
  ).run(
    input.campaignId === undefined ? current.campaignId : input.campaignId,
    input.title ?? current.title,
    input.format ?? current.format,
    input.status ?? current.status,
    now(),
    id
  )
  return getContent(db, id)
}

export function deleteContent(db: Db, id: string): void {
  const result = db.prepare('DELETE FROM contents WHERE id = ?').run(id)
  if (Number(result.changes) === 0) throw new NotFoundError(`conteúdo não encontrado: ${id}`)
}
