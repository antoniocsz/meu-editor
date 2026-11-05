'use client'

import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import type { Brand, Campaign, Product } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

type CreateKind = 'brand' | 'product' | 'campaign'

interface CreateWizardProps {
  brands: Brand[]
  products: Product[]
  onChanged: () => Promise<void>
}

/** Contexto opcional da edição: cria marca, produto e campanha, sem exigir hierarquia. */
export function CreateWizard({ brands, products, onChanged }: CreateWizardProps) {
  const [brandId, setBrandId] = useState('')
  const [productId, setProductId] = useState('')
  const [busy, setBusy] = useState<CreateKind | null>(null)
  const [error, setError] = useState<string | null>(null)

  const selectedBrandId = brands.some((brand) => brand.id === brandId) ? brandId : ''
  const selectedProductId = products.some((product) => product.id === productId) ? productId : ''

  const submit = (kind: CreateKind, handler: (data: FormData) => Promise<void>) => {
    return async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const form = event.currentTarget
      const data = new FormData(form)
      setBusy(kind)
      setError(null)
      try {
        await handler(data)
        form.reset()
      } catch (err) {
        setError(errorMessage(err))
      } finally {
        setBusy(null)
      }
    }
  }

  const createBrand = submit('brand', async (data) => {
    const brand = await api.post<Brand>('/api/brands', {
      name: data.get('name'),
      tone: data.get('tone') || null
    })
    setBrandId(brand.id)
    await onChanged()
  })

  const createProduct = submit('product', async (data) => {
    const product = await api.post<Product>('/api/products', {
      brandId: selectedBrandId,
      name: data.get('name')
    })
    setProductId(product.id)
    await onChanged()
  })

  const createCampaign = submit('campaign', async (data) => {
    await api.post<Campaign>('/api/campaigns', {
      productId: selectedProductId,
      name: data.get('name'),
      channels: String(data.get('channels') ?? '')
        .split(',')
        .map((channel) => channel.trim())
        .filter(Boolean)
    })
    await onChanged()
  })

  return (
    <div className="space-y-3">
      {error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-3">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Nova marca</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={createBrand}>
              <Field
                htmlFor="wizard-brand-name"
                label="Nome"
                hint="Como a marca aparece nas peças. Pode ser o nome público."
              >
                <Input id="wizard-brand-name" name="name" placeholder="Nome da marca" required />
              </Field>
              <Field
                htmlFor="wizard-brand-tone"
                label="Tom"
                hint="Personalidade da comunicação (ex.: direto, divertido, premium). Opcional."
              >
                <Input id="wizard-brand-tone" name="tone" placeholder="Opcional" />
              </Field>
              <Button type="submit" size="sm" className="w-full" disabled={busy !== null}>
                {busy === 'brand' ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                Criar marca
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Novo produto</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={createProduct}>
              <Field
                htmlFor="wizard-product-brand"
                label="Marca"
                hint="O produto pertence a uma marca. Marca é contexto opcional, mas organiza a lista."
              >
                <Select
                  value={selectedBrandId}
                  onValueChange={(value) => setBrandId(value ?? '')}
                  items={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
                >
                  <SelectTrigger id="wizard-product-brand" className="w-full">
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
              </Field>
              <Field
                htmlFor="wizard-product-name"
                label="Nome"
                hint="Nome interno do produto ou serviço."
              >
                <Input
                  id="wizard-product-name"
                  name="name"
                  placeholder="Nome do produto"
                  required
                />
              </Field>
              {brands.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Crie uma marca para liberar o cadastro de produtos.
                </p>
              ) : null}
              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={busy !== null || !selectedBrandId}
              >
                {busy === 'product' ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                Criar produto
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Nova campanha</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={createCampaign}>
              <Field
                htmlFor="wizard-campaign-product"
                label="Produto"
                hint="A campanha pertence a um produto. Crie o produto antes, se quiser agrupar."
              >
                <Select
                  value={selectedProductId}
                  onValueChange={(value) => setProductId(value ?? '')}
                  items={products.map((product) => ({ value: product.id, label: product.name }))}
                >
                  <SelectTrigger id="wizard-campaign-product" className="w-full">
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
              </Field>
              <Field
                htmlFor="wizard-campaign-name"
                label="Nome"
                hint="Nome curto para identificar a campanha."
              >
                <Input
                  id="wizard-campaign-name"
                  name="name"
                  placeholder="Nome da campanha"
                  required
                />
              </Field>
              <Field
                htmlFor="wizard-campaign-channels"
                label="Canais"
                hint="Canais separados por vírgula, ex.: tiktok, youtube."
              >
                <Input
                  id="wizard-campaign-channels"
                  name="channels"
                  placeholder="tiktok, youtube"
                />
              </Field>
              {products.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Crie um produto para liberar o cadastro de campanhas.
                </p>
              ) : null}
              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={busy !== null || !selectedProductId}
              >
                {busy === 'campaign' ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                Criar campanha
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
