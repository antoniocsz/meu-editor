'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { Brand, Campaign, Content, ContentStatus, Product } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { FieldLabel } from '@/components/field-hint'
import { Onboarding } from '@/components/onboarding'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

const FORMATS = ['video', 'image', 'thumbnail', 'carousel', 'post'] as const
const STATUSES: ContentStatus[] = ['draft', 'in_progress', 'ready', 'exported']
const STATUS_LABEL: Record<ContentStatus, string> = {
  draft: 'rascunho',
  in_progress: 'em andamento',
  ready: 'pronto',
  exported: 'exportado'
}

function confirmDelete(name: string, cascades: string[] = []): boolean {
  const impact = cascades.length ? `\n\nTambém serão apagados:\n- ${cascades.join('\n- ')}` : ''
  return window.confirm(`Remover "${name}"?${impact}\n\nEssa ação não pode ser desfeita.`)
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
      {children}
    </p>
  )
}

function ListSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="h-8 animate-pulse rounded-md bg-muted/60" />
      ))}
    </div>
  )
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
      <header className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Estúdio</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Organize marcas, produtos, campanhas e conteúdos. Abra um conteúdo para escrever o
            roteiro, montar a timeline e renderizar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2" aria-label="Resumo do estúdio">
          <Badge variant="secondary">{brands.length} marcas</Badge>
          <Badge variant="secondary">{products.length} produtos</Badge>
          <Badge variant="secondary">{campaigns.length} campanhas</Badge>
          <Badge variant="secondary">{contents.length} conteúdos</Badge>
        </div>
      </header>

      <Onboarding
        counts={{
          brands: brands.length,
          products: products.length,
          campaigns: campaigns.length,
          contents: contents.length
        }}
      />

      {error ? (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-destructive">Não foi possível concluir a ação</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2">
        <Card id="card-brands" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Marcas
              <Badge variant="secondary">{brands.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={submit((d) => api.post('/api/brands', { name: d.get('name'), tone: d.get('tone') || null }))}
            >
              <div className="flex-1 space-y-1">
                <FieldLabel htmlFor="brand-name" hint="Como a marca aparece nas peças. Pode ser o nome público.">Nome</FieldLabel>
                <Input id="brand-name" name="name" placeholder="Nome da marca" required />
              </div>
              <div className="flex-1 space-y-1">
                <FieldLabel htmlFor="brand-tone" hint="Personalidade da comunicação (ex.: direto, divertido, premium). Opcional.">Tom</FieldLabel>
                <Input id="brand-tone" name="tone" placeholder="Opcional" />
              </div>
              <Button type="submit">Criar</Button>
            </form>
            {loading ? (
              <ListSkeleton />
            ) : brands.length === 0 ? (
              <EmptyState>Nenhuma marca ainda. Crie a primeira no formulário acima.</EmptyState>
            ) : null}
            <ul className={loading ? 'hidden' : 'divide-y text-sm'}>
              {brands.map((brand) => (
                <li key={brand.id} className="flex items-center justify-between gap-2 py-2">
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
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    Remover
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card id="card-products" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Produtos
              <Badge variant="secondary">{products.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={submit((d) =>
                api.post('/api/products', { brandId, name: d.get('name'), description: d.get('description') || null })
              )}
            >
              <div className="w-40 space-y-1">
                <FieldLabel hint="O produto pertence a uma marca. Crie a marca primeiro.">Marca</FieldLabel>
                <Select
                  value={brandId}
                  onValueChange={(value) => setBrandId(value ?? '')}
                  items={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
                >
                  <SelectTrigger aria-label="Marca">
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
                <FieldLabel htmlFor="product-name" hint="Nome interno do produto ou serviço.">Nome</FieldLabel>
                <Input id="product-name" name="name" placeholder="Nome do produto" required />
              </div>
              <Button type="submit" disabled={!brandId}>
                Criar
              </Button>
            </form>
            {loading ? (
              <ListSkeleton />
            ) : products.length === 0 ? (
              <EmptyState>Nenhum produto ainda. Escolha uma marca e crie o primeiro.</EmptyState>
            ) : null}
            <ul className={loading ? 'hidden' : 'divide-y text-sm'}>
              {products.map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-2 py-2">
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
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    Remover
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card id="card-campaigns" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Campanhas
              <Badge variant="secondary">{campaigns.length}</Badge>
            </CardTitle>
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
                <FieldLabel hint="A campanha herda o produto. Crie o produto primeiro.">Produto</FieldLabel>
                <Select
                  value={productId}
                  onValueChange={(value) => setProductId(value ?? '')}
                  items={products.map((product) => ({ value: product.id, label: product.name }))}
                >
                  <SelectTrigger aria-label="Produto">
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
                <FieldLabel htmlFor="campaign-name" hint="Nome curto para identificar a campanha.">Nome</FieldLabel>
                <Input id="campaign-name" name="name" placeholder="Nome da campanha" required />
              </div>
              <div className="flex-1 space-y-1">
                <FieldLabel htmlFor="campaign-channels" hint="Canais separados por vírgula, ex.: tiktok, youtube.">Canais</FieldLabel>
                <Input id="campaign-channels" name="channels" placeholder="tiktok, youtube" />
              </div>
              <Button type="submit" disabled={!productId}>
                Criar
              </Button>
            </form>
            {loading ? (
              <ListSkeleton />
            ) : campaigns.length === 0 ? (
              <EmptyState>Nenhuma campanha ainda. Crie uma para agrupar conteúdos.</EmptyState>
            ) : null}
            <ul className={loading ? 'hidden' : 'divide-y text-sm'}>
              {campaigns.map((campaign) => (
                <li key={campaign.id} className="flex items-center justify-between gap-2 py-2">
                  <span>{campaign.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const campaignContents = contents.filter((c) => c.campaignId === campaign.id)
                      if (!confirmDelete(campaign.name, [`${campaignContents.length} conteúdo(s)`])) return
                      run(() => api.delete(`/api/campaigns/${campaign.id}`))
                    }}
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    Remover
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card id="card-contents" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Conteúdos
              <Badge variant="secondary">{contents.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={submit((d) =>
                api.post('/api/contents', { campaignId, title: d.get('title'), format })
              )}
            >
              <div className="w-40 space-y-1">
                <FieldLabel hint="Todo conteúdo pertence a uma campanha. Crie a campanha primeiro.">Campanha</FieldLabel>
                <Select
                  value={campaignId}
                  onValueChange={(value) => setCampaignId(value ?? '')}
                  items={campaigns.map((campaign) => ({ value: campaign.id, label: campaign.name }))}
                >
                  <SelectTrigger aria-label="Campanha">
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
                <FieldLabel htmlFor="content-title" hint="Aparece na listagem e no arquivo exportado.">Título</FieldLabel>
                <Input id="content-title" name="title" placeholder="Título do conteúdo" required />
              </div>
              <div className="w-36 space-y-1">
                <FieldLabel hint="Define proporção e uso: vídeo, imagem, thumbnail, carrossel ou post.">Formato</FieldLabel>
                <Select
                  value={format}
                  onValueChange={(value) => setFormat(value ?? 'video')}
                  items={FORMATS.map((item) => ({ value: item, label: item }))}
                >
                  <SelectTrigger aria-label="Formato">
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
            {loading ? (
              <ListSkeleton />
            ) : contents.length === 0 ? (
              <EmptyState>Nenhum conteúdo ainda. Escolha uma campanha e crie o primeiro.</EmptyState>
            ) : null}
            <ul className={loading ? 'hidden' : 'divide-y text-sm'}>
              {contents.map((content) => (
                <li key={content.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link className="font-medium underline-offset-4 hover:underline" href={`/contents/${content.id}`}>
                    {content.title}
                  </Link>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{content.format}</Badge>
                    <span className="sr-only">{STATUS_LABEL[content.status]}</span>
                    <Select
                      value={content.status}
                      onValueChange={(value) => {
                        if (value) run(() => api.patch(`/api/contents/${content.id}`, { status: value }))
                      }}
                      items={STATUSES.map((status) => ({ value: status, label: STATUS_LABEL[status] }))}
                    >
                      <SelectTrigger aria-label={`Status de ${content.title}`} className="h-8 w-32">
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
