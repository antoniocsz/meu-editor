'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowRight, Check, Loader2 } from 'lucide-react'
import type { Brand, Campaign, Content, ContentFormat, Product } from '@saas/contracts'
import { FieldLabel } from '@/components/field-hint'
import { api, errorMessage } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

const FORMATS: ContentFormat[] = ['video', 'image', 'thumbnail', 'carousel', 'post']

const STEPS = [
  { key: 'brands', title: 'Marca', description: 'Identidade e tom que os próximos passos herdam.' },
  { key: 'products', title: 'Produto', description: 'O que você divulga, ligado a uma marca.' },
  { key: 'campaigns', title: 'Campanha', description: 'Objetivo, público e canais de um produto.' },
  { key: 'contents', title: 'Conteúdo', description: 'A peça que recebe roteiro, thumbnail e vídeo.' }
] as const

export interface CreateWizardCounts {
  brands: number
  products: number
  campaigns: number
  contents: number
}

interface CreateWizardProps {
  brands: Brand[]
  products: Product[]
  campaigns: Campaign[]
  counts: CreateWizardCounts
  onChanged: () => Promise<void>
}

export function CreateWizard({ brands, products, campaigns, counts, onChanged }: CreateWizardProps) {
  const [step, setStep] = useState(() => {
    if (brands.length === 0) return 0
    if (products.length === 0) return 1
    if (campaigns.length === 0) return 2
    return 3
  })
  const [brandId, setBrandId] = useState(brands[0]?.id ?? '')
  const [productId, setProductId] = useState(products[0]?.id ?? '')
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? '')
  const [format, setFormat] = useState<ContentFormat>('video')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<{ id: string; title: string } | null>(null)

  const submit = (handler: (data: FormData) => Promise<void>) => async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setBusy(true)
    setError(null)
    setCreated(null)
    try {
      await handler(data)
      form.reset()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const createBrand = submit(async (data) => {
    const brand = await api.post<Brand>('/api/brands', {
      name: data.get('name'),
      tone: data.get('tone') || null
    })
    setBrandId(brand.id)
    setProductId('')
    setCampaignId('')
    await onChanged()
    setStep(1)
  })

  const createProduct = submit(async (data) => {
    const product = await api.post<Product>('/api/products', {
      brandId,
      name: data.get('name'),
      description: data.get('description') || null
    })
    setProductId(product.id)
    setCampaignId('')
    await onChanged()
    setStep(2)
  })

  const createCampaign = submit(async (data) => {
    const campaign = await api.post<Campaign>('/api/campaigns', {
      productId,
      name: data.get('name'),
      channels: String(data.get('channels') ?? '')
        .split(',')
        .map((channel) => channel.trim())
        .filter(Boolean)
    })
    setCampaignId(campaign.id)
    await onChanged()
    setStep(3)
  })

  const createContent = submit(async (data) => {
    const content = await api.post<Content>('/api/contents', {
      campaignId,
      title: data.get('title'),
      format
    })
    await onChanged()
    setCreated({ id: content.id, title: content.title })
  })

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base">Novo conteúdo em 4 passos</CardTitle>
            <p className="text-xs text-muted-foreground">
              Um passo por vez. Você pode voltar e criar mais itens quando quiser.
            </p>
          </div>
          <Badge variant="secondary">
            passo {step + 1} de {STEPS.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((item, index) => {
            const done = counts[item.key] > 0
            const current = index === step
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => setStep(index)}
                  aria-current={current ? 'step' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    done && 'border-emerald-500/30 bg-emerald-500/5',
                    current && 'border-primary/60 bg-primary/5'
                  )}
                >
                  <span
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-full border text-[11px]',
                      done
                        ? 'border-emerald-500 bg-emerald-500 text-black'
                        : current
                          ? 'border-primary text-primary'
                          : 'border-border text-muted-foreground'
                    )}
                    aria-hidden="true"
                  >
                    {done ? <Check className="size-3" /> : index + 1}
                  </span>
                  <span className="font-medium">{item.title}</span>
                </button>
              </li>
            )
          })}
        </ol>

        <div className="rounded-lg border bg-background/40 p-4">
          <div className="mb-3 space-y-0.5">
            <p className="text-sm font-medium">{STEPS[step]!.title}</p>
            <p className="text-xs text-muted-foreground">{STEPS[step]!.description}</p>
          </div>

          {step === 0 ? (
            <form className="flex flex-wrap items-end gap-2" onSubmit={createBrand}>
              <div className="min-w-48 flex-1 space-y-1">
                <FieldLabel
                  htmlFor="wizard-brand-name"
                  hint="Como a marca aparece nas peças. Pode ser o nome público."
                >
                  Nome
                </FieldLabel>
                <Input id="wizard-brand-name" name="name" placeholder="Nome da marca" required />
              </div>
              <div className="min-w-48 flex-1 space-y-1">
                <FieldLabel
                  htmlFor="wizard-brand-tone"
                  hint="Personalidade da comunicação (ex.: direto, divertido, premium). Opcional."
                >
                  Tom
                </FieldLabel>
                <Input id="wizard-brand-tone" name="tone" placeholder="Opcional" />
              </div>
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                Criar marca
              </Button>
            </form>
          ) : null}

          {step === 1 ? (
            <form className="flex flex-wrap items-end gap-2" onSubmit={createProduct}>
              <div className="w-full space-y-1 sm:w-48">
                <FieldLabel hint="O produto pertence a uma marca. Crie a marca primeiro.">
                  Marca
                </FieldLabel>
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
              <div className="min-w-48 flex-1 space-y-1">
                <FieldLabel htmlFor="wizard-product-name" hint="Nome interno do produto ou serviço.">
                  Nome
                </FieldLabel>
                <Input id="wizard-product-name" name="name" placeholder="Nome do produto" required />
              </div>
              <Button type="submit" disabled={busy || !brandId}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                Criar produto
              </Button>
            </form>
          ) : null}

          {step === 2 ? (
            <form className="flex flex-wrap items-end gap-2" onSubmit={createCampaign}>
              <div className="w-full space-y-1 sm:w-48">
                <FieldLabel hint="A campanha herda o produto. Crie o produto primeiro.">
                  Produto
                </FieldLabel>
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
              <div className="min-w-48 flex-1 space-y-1">
                <FieldLabel htmlFor="wizard-campaign-name" hint="Nome curto para identificar a campanha.">
                  Nome
                </FieldLabel>
                <Input id="wizard-campaign-name" name="name" placeholder="Nome da campanha" required />
              </div>
              <div className="min-w-48 flex-1 space-y-1">
                <FieldLabel
                  htmlFor="wizard-campaign-channels"
                  hint="Canais separados por vírgula, ex.: tiktok, youtube."
                >
                  Canais
                </FieldLabel>
                <Input id="wizard-campaign-channels" name="channels" placeholder="tiktok, youtube" />
              </div>
              <Button type="submit" disabled={busy || !productId}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                Criar campanha
              </Button>
            </form>
          ) : null}

          {step === 3 ? (
            <form className="flex flex-wrap items-end gap-2" onSubmit={createContent}>
              <div className="w-full space-y-1 sm:w-48">
                <FieldLabel hint="Todo conteúdo pertence a uma campanha.">Campanha</FieldLabel>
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
              <div className="min-w-48 flex-1 space-y-1">
                <FieldLabel htmlFor="wizard-content-title" hint="Aparece na listagem e no arquivo exportado.">
                  Título
                </FieldLabel>
                <Input id="wizard-content-title" name="title" placeholder="Título do conteúdo" required />
              </div>
              <div className="w-full space-y-1 sm:w-36">
                <FieldLabel hint="Define proporção e uso: vídeo, imagem, thumbnail, carrossel ou post.">
                  Formato
                </FieldLabel>
                <Select
                  value={format}
                  onValueChange={(value) => value && setFormat(value as ContentFormat)}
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
              <Button type="submit" disabled={busy || !campaignId}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                Criar conteúdo
              </Button>
            </form>
          ) : null}

          {!brandId && step === 1 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Nenhuma marca disponível.{' '}
              <button type="button" className="underline underline-offset-4" onClick={() => setStep(0)}>
                Criar marca
              </button>
            </p>
          ) : null}
          {!productId && step === 2 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Nenhum produto disponível.{' '}
              <button type="button" className="underline underline-offset-4" onClick={() => setStep(1)}>
                Criar produto
              </button>
            </p>
          ) : null}
          {!campaignId && step === 3 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Nenhuma campanha disponível.{' '}
              <button type="button" className="underline underline-offset-4" onClick={() => setStep(2)}>
                Criar campanha
              </button>
            </p>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {created ? (
          <div
            role="status"
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm"
          >
            <p className="font-medium">“{created.title}” criado.</p>
            <p className="text-muted-foreground">
              Agora siga para roteiro, thumbnail e vídeo.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href={`/contents/${created.id}`}
                className={buttonVariants({ size: 'sm' })}
              >
                Abrir conteúdo
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Button variant="outline" size="sm" onClick={() => setCreated(null)}>
                Criar outro
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
