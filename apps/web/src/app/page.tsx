'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  Clapperboard,
  Film,
  GalleryHorizontal,
  Image as ImageIcon,
  Loader2,
  MessageSquareText,
  Search,
  Tags,
  Trash2
} from 'lucide-react'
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
import { FORMAT_LABEL } from '@/components/edition-header'
import { Onboarding } from '@/components/onboarding'
import { CONTENT_STATUSES, CONTENT_STATUS_LABEL, StatusBadge } from '@/components/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { plural } from '@/lib/format'

const FORMATS: { value: ContentFormat; label: string; ratio: string }[] = [
  { value: 'video', label: 'Vídeo', ratio: '9:16' },
  { value: 'thumbnail', label: 'Thumbnail', ratio: '16:9' },
  { value: 'image', label: 'Imagem', ratio: '1:1' },
  { value: 'carousel', label: 'Carrossel', ratio: '1:1' },
  { value: 'post', label: 'Post', ratio: 'texto' }
]

const FORMAT_ICON: Record<ContentFormat, typeof Film> = {
  video: Film,
  thumbnail: Clapperboard,
  image: ImageIcon,
  carousel: GalleryHorizontal,
  post: MessageSquareText
}

type StatusFilter = ContentStatus | 'all'

const relativeTime = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })

/** "há 2 dias", "ontem", "agora": a data exata fica no title do elemento. */
function editedAgo(iso: string): string {
  const diffSeconds = (new Date(iso).getTime() - Date.now()) / 1000
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60]
  ]
  for (const [unit, seconds] of steps) {
    if (Math.abs(diffSeconds) >= seconds) {
      return relativeTime.format(Math.round(diffSeconds / seconds), unit)
    }
  }
  return 'agora'
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function confirmDelete(name: string, consequences: string[] = []): boolean {
  const detail = consequences.length
    ? `\n\n${consequences.map((item) => `- ${item}`).join('\n')}`
    : ''
  return window.confirm(`Remover "${name}"?${detail}\n\nEssa ação não pode ser desfeita.`)
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">
      {children}
    </div>
  )
}

function ListSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="h-8 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  )
}

function EditionCard({
  content,
  campaignName,
  onRemove
}: {
  content: Content
  campaignName: string | null
  onRemove: () => void
}) {
  const Icon = FORMAT_ICON[content.format]
  const format = FORMATS.find((item) => item.value === content.format)
  return (
    <li className="group/card relative flex flex-col overflow-hidden rounded-xl border bg-card transition-colors focus-within:ring-2 focus-within:ring-ring hover:border-input">
      <div className="relative grid aspect-video place-items-center bg-popover">
        <Icon className="size-8 text-subtle-foreground" strokeWidth={1.5} aria-hidden="true" />
        {format ? (
          <span className="absolute top-2.5 right-2.5 rounded bg-background/90 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            {format.ratio}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        {/* O link cobre o cartão inteiro (after:inset-0); o botão de remover fica por cima. */}
        <Link
          href={`/contents/${content.id}`}
          className="line-clamp-2 text-[15px] leading-snug font-semibold outline-none after:absolute after:inset-0 after:content-['']"
        >
          {content.title}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          {campaignName ?? 'Sem campanha'}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2">
          <StatusBadge status={content.status} />
          <span
            className="truncate text-xs text-subtle-foreground"
            title={new Date(content.updatedAt).toLocaleString('pt-BR')}
          >
            {FORMAT_LABEL[content.format]} · {editedAgo(content.updatedAt)}
          </span>
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Remover ${content.title}`}
        onClick={onRemove}
        className="absolute top-2 left-2 z-10 bg-background/80 text-muted-foreground opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 hover:bg-destructive-soft hover:text-destructive"
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </li>
  )
}

export default function StudioPage() {
  const router = useRouter()
  const [brands, setBrands] = useState<Brand[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [contents, setContents] = useState<Content[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [format, setFormat] = useState<ContentFormat>('video')
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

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

  // Ctrl+N vindo de outra tela chega como /?nova=1: foca o campo e limpa a URL.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('nova') !== '1') return
    document.getElementById('edition-title')?.focus()
    router.replace('/')
  }, [router])

  const campaignName = useCallback(
    (content: Content) => campaigns.find((item) => item.id === content.campaignId)?.name ?? null,
    [campaigns]
  )

  // Busca primeiro, depois status: as contagens dos filtros refletem o que a busca encontrou.
  const searched = useMemo(() => {
    const term = normalize(query.trim())
    const sorted = [...contents].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    if (!term) return sorted
    return sorted.filter((content) =>
      normalize(`${content.title} ${campaignName(content) ?? ''}`).includes(term)
    )
  }, [contents, query, campaignName])

  const visible = useMemo(
    () =>
      statusFilter === 'all'
        ? searched
        : searched.filter((content) => content.status === statusFilter),
    [searched, statusFilter]
  )

  const countFor = (status: StatusFilter) =>
    status === 'all'
      ? searched.length
      : searched.filter((content) => content.status === status).length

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
    try {
      const content = await api.post<Content>('/api/contents', { title, format })
      // Criar já abre: o próximo passo é sempre escrever o roteiro.
      router.push(`/contents/${content.id}`)
    } catch (err) {
      setError(errorMessage(err))
      setCreating(false)
    }
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('all')
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Edições</h1>
        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Buscar edições por título ou campanha"
            placeholder="Buscar por título ou campanha"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-9"
          />
        </div>
      </header>

      <Onboarding />

      {error ? (
        <div
          role="alert"
          className="flex gap-3 rounded-xl border border-destructive/40 bg-destructive-soft p-3 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">Não foi possível concluir a ação</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}

      <form
        onSubmit={createEdition}
        className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-5"
      >
        <div className="flex min-w-60 flex-1 flex-col gap-1.5">
          <label htmlFor="edition-title" className="text-sm font-medium">
            Nova edição
          </label>
          <Input
            id="edition-title"
            name="title"
            placeholder="Título — ex.: 3 erros que matam seu roteiro"
            required
            className="h-10 text-[15px] md:text-[15px]"
          />
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Formato</legend>
          <div className="flex flex-wrap gap-1.5">
            {FORMATS.map((item) => {
              const selected = item.value === format
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFormat(item.value)}
                  className={cn(
                    'h-10 rounded-full border px-3.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected
                      ? 'border-primary bg-warning-soft text-foreground'
                      : 'border-input text-muted-foreground hover:text-foreground'
                  )}
                >
                  {item.label}{' '}
                  <span className="font-mono text-xs text-subtle-foreground">{item.ratio}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
        <Button type="submit" size="lg" disabled={creating}>
          {creating ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {creating ? 'Criando…' : 'Criar e abrir'}
        </Button>
      </form>

      <section aria-labelledby="lista-edicoes" className="space-y-4">
        <h2 id="lista-edicoes" className="sr-only">
          Lista de edições
        </h2>
        <div role="group" aria-label="Filtrar por status" className="flex flex-wrap gap-1.5">
          {(['all', ...CONTENT_STATUSES] as StatusFilter[]).map((status) => {
            const selected = status === statusFilter
            return (
              <button
                key={status}
                type="button"
                aria-pressed={selected}
                onClick={() => setStatusFilter(status)}
                className={cn(
                  'h-8 rounded-full border px-3 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  selected
                    ? 'border-foreground bg-foreground font-medium text-background'
                    : 'border-border text-muted-foreground hover:text-foreground'
                )}
              >
                {status === 'all' ? 'Todas' : CONTENT_STATUS_LABEL[status]} · {countFor(status)}
              </button>
            )
          })}
        </div>

        {loading ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <li key={index} className="h-64 animate-pulse rounded-xl bg-card" />
            ))}
          </ul>
        ) : contents.length === 0 ? (
          <EmptyState>
            Nenhuma edição ainda. Dê um título acima e escolha o formato — é só isso para começar.
          </EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState>
            Nenhuma edição encontrada com esses filtros.{' '}
            <button
              type="button"
              onClick={clearFilters}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Limpar busca e filtros
            </button>
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
            {visible.map((content) => (
              <EditionCard
                key={content.id}
                content={content}
                campaignName={campaignName(content)}
                onRemove={() => {
                  if (
                    !confirmDelete(content.title, [
                      'Também serão apagados: roteiros e cenas, thumbnails, timeline e render jobs.'
                    ])
                  )
                    return
                  void removeItem(() => api.delete(`/api/contents/${content.id}`))
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <details
        id="contexto-marketing"
        className="group scroll-mt-20 rounded-xl border border-border/70 bg-card"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Tags className="size-4 text-muted-foreground" aria-hidden="true" />
            Contexto de marketing
            <span className="text-xs font-normal text-muted-foreground">
              opcional — {plural(brands.length, 'marca', 'marcas')} ·{' '}
              {plural(products.length, 'produto', 'produtos')} ·{' '}
              {plural(campaigns.length, 'campanha', 'campanhas')}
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
