'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, ArrowRight, ChevronDown, Loader2, Tags } from 'lucide-react'
import type {
  Brand,
  Campaign,
  Content,
  ContentFormat,
  ContentStatus,
  Product
} from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { CreateWizard } from '@/components/create-wizard'
import { Onboarding } from '@/components/onboarding'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldAction } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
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

const FORMATS: ContentFormat[] = ['video', 'image', 'thumbnail', 'carousel', 'post']
const FORMAT_LABEL: Record<ContentFormat, string> = {
  video: 'vídeo',
  image: 'imagem',
  thumbnail: 'thumbnail',
  carousel: 'carrossel',
  post: 'post'
}

function confirmDelete(name: string, consequences: string[] = []): boolean {
  const detail = consequences.length
    ? `\n\n${consequences.map((item) => `- ${item}`).join('\n')}`
    : ''
  return window.confirm(`Remover "${name}"?${detail}\n\nEssa ação não pode ser desfeita.`)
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
  const [format, setFormat] = useState<ContentFormat>('video')
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<{ id: string; title: string } | null>(null)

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

  const createEdition = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const title = String(new FormData(form).get('title') ?? '').trim()
    if (!title) return
    setError(null)
    setCreating(true)
    setCreated(null)
    try {
      const content = await api.post<Content>('/api/contents', { title, format })
      form.reset()
      await load()
      setCreated({ id: content.id, title: content.title })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Edições</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Abra uma edição para escrever o roteiro e gerar assets, ou crie uma nova só com título
            e formato. Marca, produto e campanha são contexto opcional.
          </p>
        </div>
        {loading ? null : (
          <Badge variant="secondary">
            {contents.length} {contents.length === 1 ? 'edição' : 'edições'}
          </Badge>
        )}
      </header>

      <Onboarding />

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

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Nova edição</CardTitle>
            <p className="text-xs text-muted-foreground">
              Um passo: só título e formato. Abra em seguida para escrever o roteiro.
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem_auto]"
            onSubmit={createEdition}
          >
            <Field
              htmlFor="edition-title"
              label="Título"
              hint="Aparece na lista e no arquivo exportado."
            >
              <Input
                id="edition-title"
                name="title"
                placeholder="Ex.: 3 erros que matam seu roteiro"
                required
              />
            </Field>
            <Field htmlFor="edition-format" label="Formato" hint="Define proporção e uso da peça.">
              <Select
                value={format}
                onValueChange={(value) => value && setFormat(value as ContentFormat)}
                items={FORMATS.map((item) => ({ value: item, label: FORMAT_LABEL[item] }))}
              >
                <SelectTrigger id="edition-format" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FORMATS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {FORMAT_LABEL[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <FieldAction>
              <Button type="submit" disabled={creating}>
                {creating ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                {creating ? 'Criando…' : 'Criar edição'}
              </Button>
            </FieldAction>
          </form>

          {created ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3"
            >
              <p className="text-sm">
                <span className="font-medium">“{created.title}” criada.</span>{' '}
                <span className="text-muted-foreground">Abra para escrever o roteiro.</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/contents/${created.id}`} className={buttonVariants({ size: 'sm' })}>
                  Abrir edição
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Button variant="ghost" size="sm" onClick={() => setCreated(null)}>
                  Fechar
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            Edições
            <Badge variant="secondary">{contents.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <ListSkeleton />
          ) : contents.length === 0 ? (
            <EmptyState>
              Nenhuma edição ainda. Crie a primeira acima — só precisa de título e formato.
            </EmptyState>
          ) : (
            <ul className="divide-y text-sm">
              {contents.map((content) => {
                const campaign = campaigns.find((item) => item.id === content.campaignId)
                return (
                  <li
                    key={content.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5"
                  >
                    <Link
                      href={`/contents/${content.id}`}
                      className="min-w-0 flex-1 truncate rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {content.title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{FORMAT_LABEL[content.format]}</Badge>
                      <span className="max-w-40 truncate text-xs text-muted-foreground">
                        {campaign?.name ?? 'sem campanha'}
                      </span>
                      <Select
                        value={content.status}
                        onValueChange={(value) => {
                          if (value) {
                            removeItem(() =>
                              api.patch(`/api/contents/${content.id}`, { status: value })
                            )
                          }
                        }}
                        items={STATUSES.map((status) => ({
                          value: status,
                          label: STATUS_LABEL[status]
                        }))}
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
                        className={buttonVariants({ size: 'sm' })}
                      >
                        Abrir
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remover ${content.title}`}
                        onClick={() => {
                          if (
                            !confirmDelete(content.title, [
                              'Também serão apagados: roteiros e cenas, thumbnails, timeline e render jobs.'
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
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <details
        id="contexto-marketing"
        className="group scroll-mt-20 rounded-xl border border-border/70 bg-card"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Tags className="size-4 text-muted-foreground" aria-hidden="true" />
            Contexto de marketing
            <span className="text-xs font-normal text-muted-foreground">
              opcional — {brands.length} marcas · {products.length} produtos · {campaigns.length}{' '}
              campanhas
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-4 border-t border-border/70 p-4">
          {loading ? (
            <ListSkeleton />
          ) : (
            <>
              <CreateWizard brands={brands} products={products} onChanged={load} />
              <div className="grid gap-4 md:grid-cols-3">
                <Card size="sm">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-2 text-sm">
                      Marcas
                      <Badge variant="secondary">{brands.length}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {brands.length === 0 ? (
                      <EmptyState>Nenhuma marca ainda.</EmptyState>
                    ) : (
                      <ul className="divide-y text-sm">
                        {brands.map((brand) => (
                          <li
                            key={brand.id}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <span className="truncate">{brand.name}</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Remover ${brand.name}`}
                              onClick={() => {
                                const brandProducts = products.filter(
                                  (product) => product.brandId === brand.id
                                )
                                if (
                                  !confirmDelete(brand.name, [
                                    `Produtos desta marca: ${brandProducts.length}. Eles ficam sem marca e continuam existindo.`,
                                    'Campanhas e edições não são apagadas.'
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

                <Card size="sm">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-2 text-sm">
                      Produtos
                      <Badge variant="secondary">{products.length}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {products.length === 0 ? (
                      <EmptyState>Nenhum produto ainda.</EmptyState>
                    ) : (
                      <ul className="divide-y text-sm">
                        {products.map((product) => (
                          <li
                            key={product.id}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <span className="truncate">{product.name}</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Remover ${product.name}`}
                              onClick={() => {
                                const productCampaigns = campaigns.filter(
                                  (campaign) => campaign.productId === product.id
                                )
                                if (
                                  !confirmDelete(product.name, [
                                    `Campanhas deste produto: ${productCampaigns.length}. Elas ficam sem produto e continuam existindo.`,
                                    'As edições não são apagadas.'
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

                <Card size="sm">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-2 text-sm">
                      Campanhas
                      <Badge variant="secondary">{campaigns.length}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {campaigns.length === 0 ? (
                      <EmptyState>Nenhuma campanha ainda.</EmptyState>
                    ) : (
                      <ul className="divide-y text-sm">
                        {campaigns.map((campaign) => (
                          <li
                            key={campaign.id}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <span className="truncate">{campaign.name}</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Remover ${campaign.name}`}
                              onClick={() => {
                                const campaignContents = contents.filter(
                                  (content) => content.campaignId === campaign.id
                                )
                                if (
                                  !confirmDelete(campaign.name, [
                                    `Edições nesta campanha: ${campaignContents.length}. Elas ficam “sem campanha” e continuam existindo.`
                                  ])
                                )
                                  return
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
              </div>
            </>
          )}
        </div>
      </details>
    </main>
  )
}
