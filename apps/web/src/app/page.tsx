'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Brand, Campaign, Content, ContentStatus, Product } from '@saas/contracts'
import { api, errorMessage } from '../lib/api'

const FORMATS = ['video', 'image', 'thumbnail', 'carousel', 'post'] as const
const STATUSES: ContentStatus[] = ['draft', 'in_progress', 'ready', 'exported']

export default function StudioPage() {
  const [brands, setBrands] = useState<Brand[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [contents, setContents] = useState<Content[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [b, p, c, co] = await Promise.all([
      api.get<Brand[]>('/api/brands'),
      api.get<Product[]>('/api/products'),
      api.get<Campaign[]>('/api/campaigns'),
      api.get<Content[]>('/api/contents')
    ])
    setBrands(b)
    setProducts(p)
    setCampaigns(c)
    setContents(co)
  }, [])

  useEffect(() => {
    load()
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false))
  }, [load])

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
      await load()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const onSubmit = (fn: (data: FormData) => Promise<unknown>) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    run(async () => {
      await fn(data)
      form.reset()
    })
  }

  return (
    <main className="studio">
      <header className="top">
        <div>
          <h1>meu-editor</h1>
          <p className="muted">Estúdio de mídia — campanhas, roteiros, thumbnails e vídeos</p>
        </div>
        <span className="pill">
          {brands.length} marcas · {products.length} produtos · {campaigns.length} campanhas ·{' '}
          {contents.length} conteúdos
        </span>
      </header>

      {error ? <p className="error">{error}</p> : null}
      {loading ? <p className="muted">carregando…</p> : null}

      <section className="grid">
        <div className="panel">
          <h2>Marcas</h2>
          <form onSubmit={onSubmit((d) => api.post('/api/brands', { name: d.get('name'), tone: d.get('tone') || null }))}>
            <input name="name" placeholder="Nome da marca" required />
            <input name="tone" placeholder="Tom (opcional)" />
            <button type="submit">Criar</button>
          </form>
          <ul className="list">
            {brands.map((brand) => (
              <li key={brand.id}>
                <span>{brand.name}</span>
                <button className="ghost" onClick={() => run(() => api.delete(`/api/brands/${brand.id}`))}>
                  remover
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>Produtos</h2>
          <form
            onSubmit={onSubmit((d) =>
              api.post('/api/products', { brandId: d.get('brandId'), name: d.get('name') })
            )}
          >
            <select name="brandId" required>
              <option value="">Marca…</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>
            <input name="name" placeholder="Nome do produto" required />
            <button type="submit">Criar</button>
          </form>
          <ul className="list">
            {products.map((product) => (
              <li key={product.id}>
                <span>{product.name}</span>
                <button className="ghost" onClick={() => run(() => api.delete(`/api/products/${product.id}`))}>
                  remover
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>Campanhas</h2>
          <form
            onSubmit={onSubmit((d) =>
              api.post('/api/campaigns', {
                productId: d.get('productId'),
                name: d.get('name'),
                channels: String(d.get('channels') ?? '')
                  .split(',')
                  .map((c) => c.trim())
                  .filter(Boolean)
              })
            )}
          >
            <select name="productId" required>
              <option value="">Produto…</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
            <input name="name" placeholder="Nome da campanha" required />
            <input name="channels" placeholder="canais (tiktok, youtube)" />
            <button type="submit">Criar</button>
          </form>
          <ul className="list">
            {campaigns.map((campaign) => (
              <li key={campaign.id}>
                <span>{campaign.name}</span>
                <button className="ghost" onClick={() => run(() => api.delete(`/api/campaigns/${campaign.id}`))}>
                  remover
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>Conteúdos</h2>
          <form
            onSubmit={onSubmit((d) =>
              api.post('/api/contents', {
                campaignId: d.get('campaignId'),
                title: d.get('title'),
                format: d.get('format')
              })
            )}
          >
            <select name="campaignId" required>
              <option value="">Campanha…</option>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </option>
              ))}
            </select>
            <input name="title" placeholder="Título do conteúdo" required />
            <select name="format" required>
              {FORMATS.map((format) => (
                <option key={format} value={format}>
                  {format}
                </option>
              ))}
            </select>
            <button type="submit">Criar</button>
          </form>
          <ul className="list">
            {contents.map((content) => (
              <li key={content.id}>
                <span>{content.title}</span>
                <span className="tags">
                  <span className="pill">{content.format}</span>
                  <select
                    value={content.status}
                    onChange={(event) =>
                      run(() => api.patch(`/api/contents/${content.id}`, { status: event.target.value }))
                    }
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                  <button className="ghost" onClick={() => run(() => api.delete(`/api/contents/${content.id}`))}>
                    remover
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  )
}
