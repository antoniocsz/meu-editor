import type { FastifyInstance } from 'fastify'
import type { BrandInput, CampaignInput, ContentInput, ProductInput } from '@saas/contracts'
import type { Db } from '../../storage'
import {
  createBrand,
  createCampaign,
  createContent,
  createProduct,
  deleteBrand,
  deleteCampaign,
  deleteContent,
  deleteProduct,
  getBrand,
  getCampaign,
  getContent,
  getProduct,
  listBrands,
  listCampaigns,
  listContents,
  listProducts,
  updateBrand,
  updateCampaign,
  updateContent,
  updateProduct
} from './repository'

const brandCreate = {
  type: 'object',
  required: ['name'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    colors: { type: 'array', items: { type: 'string' } },
    fonts: { type: 'array', items: { type: 'string' } },
    tone: { type: ['string', 'null'] }
  }
}

const brandPatch = { ...brandCreate, required: [], minProperties: 1 } as const

const productCreate = {
  type: 'object',
  required: ['brandId', 'name'],
  additionalProperties: false,
  properties: {
    brandId: { type: 'string', minLength: 1 },
    name: { type: 'string', minLength: 1 },
    description: { type: ['string', 'null'] }
  }
}

const productPatch = { ...productCreate, required: [], minProperties: 1 } as const

const campaignCreate = {
  type: 'object',
  required: ['productId', 'name'],
  additionalProperties: false,
  properties: {
    productId: { type: 'string', minLength: 1 },
    name: { type: 'string', minLength: 1 },
    objective: { type: ['string', 'null'] },
    audience: { type: ['string', 'null'] },
    startDate: { type: ['string', 'null'] },
    endDate: { type: ['string', 'null'] },
    channels: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: ['planned', 'active', 'paused', 'done'] }
  }
}

const campaignPatch = { ...campaignCreate, required: [], minProperties: 1 } as const

const contentCreate = {
  type: 'object',
  required: ['campaignId', 'title', 'format'],
  additionalProperties: false,
  properties: {
    campaignId: { type: 'string', minLength: 1 },
    title: { type: 'string', minLength: 1 },
    format: { type: 'string', enum: ['video', 'image', 'thumbnail', 'carousel', 'post'] },
    status: { type: 'string', enum: ['draft', 'in_progress', 'ready', 'exported'] }
  }
}

const contentPatch = { ...contentCreate, required: [], minProperties: 1 } as const

type IdParams = { id: string }

export function registerStudioRoutes(app: FastifyInstance, db: Db) {
  /* brands */
  app.get('/api/brands', async () => listBrands(db))
  app.get<{ Params: IdParams }>('/api/brands/:id', async (req) => getBrand(db, req.params.id))
  app.post<{ Body: BrandInput }>('/api/brands', { schema: { body: brandCreate } }, async (req, reply) => {
    reply.code(201)
    return createBrand(db, req.body)
  })
  app.patch<{ Params: IdParams; Body: Partial<BrandInput> }>(
    '/api/brands/:id',
    { schema: { body: brandPatch } },
    async (req) => updateBrand(db, req.params.id, req.body)
  )
  app.delete<{ Params: IdParams }>('/api/brands/:id', async (req, reply) => {
    deleteBrand(db, req.params.id)
    reply.code(204)
  })

  /* products */
  app.get<{ Querystring: { brandId?: string } }>('/api/products', async (req) =>
    listProducts(db, req.query.brandId)
  )
  app.get<{ Params: IdParams }>('/api/products/:id', async (req) => getProduct(db, req.params.id))
  app.post<{ Body: ProductInput }>('/api/products', { schema: { body: productCreate } }, async (req, reply) => {
    reply.code(201)
    return createProduct(db, req.body)
  })
  app.patch<{ Params: IdParams; Body: Partial<ProductInput> }>(
    '/api/products/:id',
    { schema: { body: productPatch } },
    async (req) => updateProduct(db, req.params.id, req.body)
  )
  app.delete<{ Params: IdParams }>('/api/products/:id', async (req, reply) => {
    deleteProduct(db, req.params.id)
    reply.code(204)
  })

  /* campaigns */
  app.get<{ Querystring: { productId?: string } }>('/api/campaigns', async (req) =>
    listCampaigns(db, req.query.productId)
  )
  app.get<{ Params: IdParams }>('/api/campaigns/:id', async (req) => getCampaign(db, req.params.id))
  app.post<{ Body: CampaignInput }>(
    '/api/campaigns',
    { schema: { body: campaignCreate } },
    async (req, reply) => {
      reply.code(201)
      return createCampaign(db, req.body)
    }
  )
  app.patch<{ Params: IdParams; Body: Partial<CampaignInput> }>(
    '/api/campaigns/:id',
    { schema: { body: campaignPatch } },
    async (req) => updateCampaign(db, req.params.id, req.body)
  )
  app.delete<{ Params: IdParams }>('/api/campaigns/:id', async (req, reply) => {
    deleteCampaign(db, req.params.id)
    reply.code(204)
  })

  /* contents */
  app.get<{ Querystring: { campaignId?: string } }>('/api/contents', async (req) =>
    listContents(db, req.query.campaignId)
  )
  app.get<{ Params: IdParams }>('/api/contents/:id', async (req) => getContent(db, req.params.id))
  app.post<{ Body: ContentInput }>('/api/contents', { schema: { body: contentCreate } }, async (req, reply) => {
    reply.code(201)
    return createContent(db, req.body)
  })
  app.patch<{ Params: IdParams; Body: Partial<ContentInput> }>(
    '/api/contents/:id',
    { schema: { body: contentPatch } },
    async (req) => updateContent(db, req.params.id, req.body)
  )
  app.delete<{ Params: IdParams }>('/api/contents/:id', async (req, reply) => {
    deleteContent(db, req.params.id)
    reply.code(204)
  })
}
