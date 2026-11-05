'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Asset, Thumbnail, ThumbnailConfig } from '@saas/contracts'
import { FieldLabel } from '@/components/field-hint'
import { api, errorMessage } from '@/lib/api'
import { ThumbnailCanvas } from '@/components/canvas/thumbnail-canvas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const DEFAULT_CONFIG: ThumbnailConfig = {
  backgroundColor: '#111827',
  title: 'Seu título aqui',
  subtitle: 'Subtítulo de apoio',
  titleColor: '#ffffff',
  subtitleColor: '#e5e7eb',
  titleSize: 84,
  subtitleSize: 40,
  overlay: 0.25
}

export default function ThumbnailsPage() {
  const params = useParams<{ id: string }>()
  const contentId = params.id
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const [config, setConfig] = useState<ThumbnailConfig>(DEFAULT_CONFIG)
  const [images, setImages] = useState<Asset[]>([])
  const [thumbnails, setThumbnails] = useState<Thumbnail[]>([])
  const [name, setName] = useState('Thumbnail')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [assets, list] = await Promise.all([
      api.get<Asset[]>('/api/assets?kind=image'),
      api.get<Thumbnail[]>(`/api/contents/${contentId}/thumbnails`)
    ])
    setImages(assets)
    setThumbnails(list)
  }, [contentId])

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)))
  }, [load])

  const backgroundUrl = config.backgroundAssetId
    ? `/api/assets/${config.backgroundAssetId}/file`
    : null

  const save = async () => {
    setError(null)
    setMessage(null)
    try {
      await api.post(`/api/contents/${contentId}/thumbnails`, { name, config })
      setMessage('variação salva')
      await load()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const exportPng = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    setError(null)
    setMessage(null)
    canvas.toBlob(async (blob) => {
      if (!blob) {
        setError('falha ao gerar PNG')
        return
      }
      try {
        const data = new FormData()
        data.append('file', new File([blob], 'thumbnail.png', { type: 'image/png' }))
        data.append('kind', 'thumbnail')
        data.append('contentId', contentId)
        data.append('name', name)
        data.append('tags', 'thumbnail')
        const response = await fetch('/api/assets', { method: 'POST', body: data })
        if (!response.ok) throw new Error(await response.text())
        const asset = (await response.json()) as Asset
        setMessage(`PNG exportado como asset ${asset.name}`)
        await load()
      } catch (err) {
        setError(errorMessage(err))
      }
    }, 'image/png')
  }

  const loadThumbnail = (thumbnail: Thumbnail) => {
    setConfig(thumbnail.config)
    setName(thumbnail.name)
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link className="text-sm text-muted-foreground underline-offset-4 hover:underline" href={`/contents/${contentId}`}>
            ← voltar ao conteúdo
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Thumbnail</h1>
          <p className="text-sm text-muted-foreground">Editor 1280×720 · export PNG</p>
        </div>
        <Badge variant="outline">{thumbnails.length} variações</Badge>
      </header>

      {error ? (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
        >
          <div className="space-y-1">
            <p className="font-medium text-destructive">Não foi possível concluir</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}
      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {message}
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardContent className="space-y-3 pt-6">
            <ThumbnailCanvas config={config} backgroundUrl={backgroundUrl} canvasRef={canvasRef} />
            <div className="flex flex-wrap gap-2">
              <Button onClick={save}>Salvar variação</Button>
              <Button variant="outline" onClick={exportPng}>
                Exportar PNG
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Configuração</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-name" hint="Como essa variação aparece na lista de thumbnails salvas.">Nome da variação</FieldLabel>
              <Input id="thumb-name" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-bg-asset" hint="Imagem que preenche o fundo; sem ela, usa a cor sólida.">Imagem de fundo</FieldLabel>
              <Select
                value={config.backgroundAssetId ?? 'none'}
                onValueChange={(value) =>
                  setConfig({ ...config, backgroundAssetId: value === 'none' ? null : value })
                }
                items={[
                  { value: 'none', label: 'Cor sólida' },
                  ...images.map((image) => ({ value: image.id, label: image.name }))
                ]}
              >
                <SelectTrigger id="thumb-bg-asset">
                  <SelectValue placeholder="Cor sólida" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Cor sólida</SelectItem>
                  {images.map((image) => (
                    <SelectItem key={image.id} value={image.id}>
                      {image.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-bg" hint="Usada quando não há imagem de fundo.">Cor de fundo</FieldLabel>
              <Input
                id="thumb-bg"
                type="color"
                value={config.backgroundColor ?? '#111827'}
                onChange={(event) => setConfig({ ...config, backgroundColor: event.target.value })}
              />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-title" hint="Texto principal, quebrado em até 3 linhas.">Título</FieldLabel>
              <Textarea
                id="thumb-title"
                rows={2}
                value={config.title ?? ''}
                onChange={(event) => setConfig({ ...config, title: event.target.value })}
              />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-subtitle" hint="Texto de apoio, em até 2 linhas.">Subtítulo</FieldLabel>
              <Textarea
                id="thumb-subtitle"
                rows={2}
                value={config.subtitle ?? ''}
                onChange={(event) => setConfig({ ...config, subtitle: event.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <FieldLabel htmlFor="thumb-title-size" hint="Tamanho da fonte do título em pixels.">Título (px)</FieldLabel>
                <Input
                  id="thumb-title-size"
                  type="number"
                  min={8}
                  max={200}
                  value={config.titleSize ?? 84}
                  onChange={(event) => setConfig({ ...config, titleSize: Number(event.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="thumb-sub-size" hint="Tamanho da fonte do subtítulo em pixels.">Subtítulo (px)</FieldLabel>
                <Input
                  id="thumb-sub-size"
                  type="number"
                  min={8}
                  max={160}
                  value={config.subtitleSize ?? 40}
                  onChange={(event) => setConfig({ ...config, subtitleSize: Number(event.target.value) })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-overlay" hint="Escurece a imagem para o texto ficar legível. 0 = sem escurecer.">Overlay (0–0.9)</FieldLabel>
              <Input
                id="thumb-overlay"
                type="number"
                step={0.05}
                min={0}
                max={0.9}
                value={config.overlay ?? 0}
                onChange={(event) => setConfig({ ...config, overlay: Number(event.target.value) })}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            Variações salvas
            <Badge variant="secondary">{thumbnails.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {thumbnails.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
              Nenhuma variação salva. Ajuste a configuração e clique em “Salvar variação”.
            </p>
          ) : null}
          {thumbnails.map((thumbnail) => (
            <div key={thumbnail.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
              <span>
                {thumbnail.name}{' '}
                <span className="text-muted-foreground">
                  {thumbnail.width}×{thumbnail.height}
                </span>
              </span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" onClick={() => loadThumbnail(thumbnail)}>
                  Carregar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remover variação ${thumbnail.name}`}
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={async () => {
                    if (!window.confirm(`Remover a variação "${thumbnail.name}"? Essa ação não pode ser desfeita.`)) {
                      return
                    }
                    setError(null)
                    try {
                      await api.delete(`/api/thumbnails/${thumbnail.id}`)
                      await load()
                    } catch (err) {
                      setError(errorMessage(err))
                    }
                  }}
                >
                  Remover
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </main>
  )
}
