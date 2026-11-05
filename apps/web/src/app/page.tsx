'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Brand, Campaign, Content, ContentStatus, Product } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

const FORMATS = ['video', 'image', 'thumbnail', 'carousel', 'post'] as const
const STATUSES: ContentStatus[] = ['draft', 'in_progress', 'ready', 'exported']

function confirmDelete(name: string, cascades: string[] = []): boolean {
  const impact = cascades.length ? `\n\nTambém serão apagados:\n- ${cascades.join('\n- ')}` : ''
  return window.confirm(`Remover "${name}"?${impact}\n\nEssa ação não pode ser desfeita.`)
}

export default function StudioPage() {
  const [brands, setBrands] = useState<Brand[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [contents, setContents] = useState<Content[]>([])
  const [brandId, setBrandId] = useState('')
  const [productId, setProductId] = useState('')
  const [campaignId, setCampaignId] = useState('')
  const [format, setFormat] = useState<string>('video')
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

  const submit = (fn: (data: FormData) => Promise<unknown>) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    run(async () => {
      await fn(data)
      form.reset()
    })
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">meu-editor</h1>
          <p className="text-sm text-muted-foreground">
            Estúdio de mídia — campanhas, roteiros, thumbnails e vídeos
          </p>
        </div>
        <Badge variant="outline">
          {brands.length} marcas · {products.length} produtos · {campaigns.length} campanhas ·{' '}
          {contents.length} conteúdos
        </Badge>
        <Link
          href="/assets"
          className="inline-flex h-9 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-xs hover:bg-accent hover:text-accent-foreground"
        >
          Assets
        </Link>
      </header>

      {error ? (
        <p className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive whitespace-pre-wrap">
          {error}
        </p>
      ) : null}
      {loading ? <p className="text-sm text-muted-foreground">carregando…</p> : null}

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Marcas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={submit((d) => api.post('/api/brands', { name: d.get('name'), tone: d.get('tone') || null }))}
            >
              <div className="flex-1 space-y-1">
                <Label htmlFor="brand-name">Nome</Label>
                <Input id="brand-name" name="name" placeholder="Nome da marca" required />
              </div>
              <div className="flex-1 space-y-1">
                <Label htmlFor="brand-tone">Tom</Label>
                <Input id="brand-tone" name="tone" placeholder="Opcional" />
              </div>
              <Button type="submit">Criar</Button>
            </form>
            <ul className="space-y-2 text-sm">
              {brands.map((brand) => (
                <li key={brand.id} className="flex items-center justify-between border-t pt-2">
                  <span>{brand.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const brandProducts = products.filter((p) => p.brandId === brand.id)
                      const brandCampaigns = campaigns.filter((c) =>
                        brandProducts.some((p) => p.id === c.productId)
                      )
                      const brandContents = contents.filter((c) =>
                        brandCampaigns.some((campaign) => campaign.id === c.campaignId)
                      )
                      if (
                        !confirmDelete(brand.name, [
                          `${brandProducts.length} produto(s)`,
                          `${brandCampaigns.length} campanha(s)`,
                          `${brandContents.length} conteúdo(s)`
                        ])
                      )
                        return
                      run(() => api.delete(`/api/brands/${brand.id}`))
                    }}
                  >
                    remover
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Produtos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={submit((d) =>
                api.post('/api/products', { brandId, name: d.get('name'), description: d.get('description') || null })
              )}
            >
              <div className="w-40 space-y-1">
                <Label>Marca</Label>
                <Select value={brandId} onValueChange={(value) => setBrandId(value ?? '')}>
                  <SelectTrigger>
                    <SelectValue placeholder="Marca…" />
                  </SelectTrigger>
                  <SelectContent>
                    {brands.map((brand) => (
                      <SelectItem key={brand.id} value={brand.id}>
                        {brand.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 space-y-1">
                <Label htmlFor="product-name">Nome</Label>
                <Input id="product-name" name="name" placeholder="Nome do produto" required />
              </div>
              <Button type="submit" disabled={!brandId}>
                Criar
              </Button>
            </form>
            <ul className="space-y-2 text-sm">
              {products.map((product) => (
                <li key={product.id} className="flex items-center justify-between border-t pt-2">
                  <span>{product.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const productCampaigns = campaigns.filter((c) => c.productId === product.id)
                      const productContents = contents.filter((c) =>
                        productCampaigns.some((campaign) => campaign.id === c.campaignId)
                      )
                      if (
                        !confirmDelete(product.name, [
                          `${productCampaigns.length} campanha(s)`,
                          `${productContents.length} conteúdo(s)`
                        ])
                      )
                        return
                      run(() => api.delete(`/api/products/${product.id}`))
                    }}
                  >
                    remover
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Campanhas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={submit((d) =>
                api.post('/api/campaigns', {
                  productId,
                  name: d.get('name'),
                  channels: String(d.get('channels') ?? '')
                    .split(',')
                    .map((c) => c.trim())
                    .filter(Boolean)
                })
              )}
            >
              <div className="w-40 space-y-1">
                <Label>Produto</Label>
                <Select value={productId} onValueChange={(value) => setProductId(value ?? '')}>
                  <SelectTrigger>
                    <SelectValue placeholder="Produto…" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((product) => (
                      <SelectItem key={product.id} value={product.id}>
                        {product.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 space-y-1">
                <Label htmlFor="campaign-name">Nome</Label>
                <Input id="campaign-name" name="name" placeholder="Nome da campanha" required />
              </div>
              <div className="flex-1 space-y-1">
                <Label htmlFor="campaign-channels">Canais</Label>
                <Input id="campaign-channels" name="channels" placeholder="tiktok, youtube" />
              </div>
              <Button type="submit" disabled={!productId}>
                Criar
              </Button>
            </form>
            <ul className="space-y-2 text-sm">
              {campaigns.map((campaign) => (
                <li key={campaign.id} className="flex items-center justify-between border-t pt-2">
                  <span>{campaign.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const campaignContents = contents.filter((c) => c.campaignId === campaign.id)
                      if (!confirmDelete(campaign.name, [`${campaignContents.length} conteúdo(s)`])) return
                      run(() => api.delete(`/api/campaigns/${campaign.id}`))
                    }}
                  >
                    remover
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Conteúdos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={submit((d) =>
                api.post('/api/contents', { campaignId, title: d.get('title'), format })
              )}
            >
              <div className="w-40 space-y-1">
                <Label>Campanha</Label>
                <Select value={campaignId} onValueChange={(value) => setCampaignId(value ?? '')}>
                  <SelectTrigger>
                    <SelectValue placeholder="Campanha…" />
                  </SelectTrigger>
                  <SelectContent>
                    {campaigns.map((campaign) => (
                      <SelectItem key={campaign.id} value={campaign.id}>
                        {campaign.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 space-y-1">
                <Label htmlFor="content-title">Título</Label>
                <Input id="content-title" name="title" placeholder="Título do conteúdo" required />
              </div>
              <div className="w-36 space-y-1">
                <Label>Formato</Label>
                <Select value={format} onValueChange={(value) => setFormat(value ?? 'video')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FORMATS.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" disabled={!campaignId}>
                Criar
              </Button>
            </form>
            <ul className="space-y-2 text-sm">
              {contents.map((content) => (
                <li key={content.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                  <Link className="font-medium underline-offset-4 hover:underline" href={`/contents/${content.id}`}>
                    {content.title}
                  </Link>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{content.format}</Badge>
                    <Select
                      value={content.status}
                      onValueChange={(value) => {
                        if (value) run(() => api.patch(`/api/contents/${content.id}`, { status: value }))
                      }}
                    >
                      <SelectTrigger className="h-8 w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((status) => (
                          <SelectItem key={status} value={status}>
                            {status}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (
                          !confirmDelete(content.title, [
                            'roteiros e cenas',
                            'thumbnails',
                            'timeline e render jobs',
                            'exports em disco'
                          ])
                        )
                          return
                        run(() => api.delete(`/api/contents/${content.id}`))
                      }}
                    >
                      remover
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </section>
    </main>
  )
}
