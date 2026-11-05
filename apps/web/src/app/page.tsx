'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import type { Brand, Campaign, Content, ContentStatus, Product } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { CreateWizard } from '@/components/create-wizard'
import { Onboarding } from '@/components/onboarding'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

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

  const removeItem = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
      await load()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Estúdio</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Crie uma marca, um produto, uma campanha e o conteúdo. Depois abra o conteúdo para
            escrever o roteiro, montar a thumbnail e renderizar o vídeo.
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

      {loading ? (
        <Card>
          <CardContent className="pt-6">
            <ListSkeleton />
          </CardContent>
        </Card>
      ) : (
        <CreateWizard
          brands={brands}
          products={products}
          campaigns={campaigns}
          counts={{
            brands: brands.length,
            products: products.length,
            campaigns: campaigns.length,
            contents: contents.length
          }}
          onChanged={load}
        />
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <Card id="card-brands" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Marcas
              <Badge variant="secondary">{brands.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <ListSkeleton />
            ) : brands.length === 0 ? (
              <EmptyState>Nenhuma marca. Use o passo 1 acima para criar a primeira.</EmptyState>
            ) : (
              <ul className="divide-y text-sm">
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
                        removeItem(() => api.delete(`/api/brands/${brand.id}`))
                      }}
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      Remover
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card id="card-products" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Produtos
              <Badge variant="secondary">{products.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <ListSkeleton />
            ) : products.length === 0 ? (
              <EmptyState>Nenhum produto. Use o passo 2 acima para criar o primeiro.</EmptyState>
            ) : (
              <ul className="divide-y text-sm">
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
                        removeItem(() => api.delete(`/api/products/${product.id}`))
                      }}
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      Remover
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card id="card-campaigns" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Campanhas
              <Badge variant="secondary">{campaigns.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <ListSkeleton />
            ) : campaigns.length === 0 ? (
              <EmptyState>Nenhuma campanha. Use o passo 3 acima para criar a primeira.</EmptyState>
            ) : (
              <ul className="divide-y text-sm">
                {campaigns.map((campaign) => (
                  <li key={campaign.id} className="flex items-center justify-between gap-2 py-2">
                    <span>{campaign.name}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const campaignContents = contents.filter((c) => c.campaignId === campaign.id)
                        if (!confirmDelete(campaign.name, [`${campaignContents.length} conteúdo(s)`])) return
                        removeItem(() => api.delete(`/api/campaigns/${campaign.id}`))
                      }}
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      Remover
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card id="card-contents" className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              Conteúdos
              <Badge variant="secondary">{contents.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <ListSkeleton />
            ) : contents.length === 0 ? (
              <EmptyState>Nenhum conteúdo. Use o passo 4 acima para criar o primeiro.</EmptyState>
            ) : (
              <ul className="divide-y text-sm">
                {contents.map((content) => (
                  <li key={content.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link
                      className="font-medium underline-offset-4 hover:underline"
                      href={`/contents/${content.id}`}
                    >
                      {content.title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{content.format}</Badge>
                      <Select
                        value={content.status}
                        onValueChange={(value) => {
                          if (value) removeItem(() => api.patch(`/api/contents/${content.id}`, { status: value }))
                        }}
                        items={STATUSES.map((status) => ({ value: status, label: STATUS_LABEL[status] }))}
                      >
                        <SelectTrigger
                          aria-label={`Status de ${content.title}`}
                          className="h-8 w-32"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUSES.map((status) => (
                            <SelectItem key={status} value={status}>
                              {STATUS_LABEL[status]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Link
                        href={`/contents/${content.id}`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        Abrir
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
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
                          removeItem(() => api.delete(`/api/contents/${content.id}`))
                        }}
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        Remover
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </main>
  )
}
