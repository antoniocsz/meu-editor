'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Copy, ExternalLink, Search } from 'lucide-react'
import { licenseLabel, type Asset, type ImageGenerateResult, type ImageProviderInfo } from '@saas/contracts'
import { OpenverseSearch } from '@/components/assets/openverse-search'
import { useToast } from '@/components/toast'
import { api, errorMessage } from '@/lib/api'
import { fileTypeLabel, plural } from '@/lib/format'
import { Segmented } from '@/components/segmented'
import { useUndoableDelete } from '@/lib/use-undoable-delete'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldAction } from '@/components/ui/field'
import { FileInput } from '@/components/ui/file-input'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const KIND_LABEL: Record<string, string> = {
  image: 'imagem',
  thumbnail: 'thumbnail',
  video: 'vídeo',
  audio: 'áudio',
  document: 'documento'
}

type KindFilter = 'all' | 'image' | 'video' | 'audio' | 'document'

/** Thumbnail conta como imagem: para quem procura, os dois são "imagens". */
const KIND_FILTERS: { value: KindFilter; label: string; kinds: string[] }[] = [
  { value: 'all', label: 'Todos', kinds: [] },
  { value: 'image', label: 'Imagens', kinds: ['image', 'thumbnail'] },
  { value: 'video', label: 'Vídeos', kinds: ['video'] },
  { value: 'audio', label: 'Áudio', kinds: ['audio'] },
  { value: 'document', label: 'Documentos', kinds: ['document'] }
]

function normalize(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function humanDuration(seconds: number | null) {
  if (!seconds) return null
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m${Math.round(seconds % 60)}s` : `${Math.round(seconds)}s`
}

function humanDimensions(width: number | null, height: number | null) {
  return width && height ? `${width}×${height}` : null
}

function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** Custo do provider em USD com 3 casas e vírgula decimal; `null` quando desconhecido. */
function humanCost(costUsd: number | null) {
  if (costUsd === null || !Number.isFinite(costUsd)) return null
  return `US$ ${costUsd.toFixed(3).replace('.', ',')}`
}

export default function AssetsPage() {
  const [assets, setAssets] = useState<Asset[]>([])
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [providers, setProviders] = useState<ImageProviderInfo[]>([])
  const [provider, setProvider] = useState('manual')
  const [prompt, setPrompt] = useState('')
  const [generating, setGenerating] = useState(false)
  const [loading, setLoading] = useState(true)
  const { remove: removeLater, isPending } = useUndoableDelete()
  const { toast } = useToast()
  const visible = assets.filter((asset) => !isPending(asset.id))
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')

  // Busca primeiro, depois tipo: a contagem de cada tipo reflete o que a busca encontrou.
  const searched = useMemo(() => {
    const term = normalize(query.trim())
    if (!term) return visible
    return visible.filter((asset) => normalize(`${asset.name} ${asset.tags.join(' ')}`).includes(term))
  }, [visible, query])
  const countFor = (value: KindFilter) => {
    const kinds = KIND_FILTERS.find((item) => item.value === value)?.kinds ?? []
    return value === 'all' ? searched.length : searched.filter((asset) => kinds.includes(asset.kind)).length
  }
  const shown =
    kind === 'all'
      ? searched
      : searched.filter((asset) =>
        (KIND_FILTERS.find((item) => item.value === kind)?.kinds ?? []).includes(asset.kind)
      )
  const filtering = query.trim() !== '' || kind !== 'all'

  const load = useCallback(async () => {
    setAssets(await api.get<Asset[]>('/api/assets'))
  }, [])

  useEffect(() => {
    load()
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false))
    api.get<ImageProviderInfo[]>('/api/image-providers').then(setProviders).catch(() => {})
  }, [load])

  const generate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setGenerating(true)
    try {
      const result = await api.post<ImageGenerateResult>(
        '/api/image-providers/generate',
        {
          provider,
          prompt,
          width: 1080,
          height: 1920
        },
        // Provider de imagem pode levar até 180s; o cliente espera o pior caso do estúdio.
        { timeoutMs: 360_000 }
      )
      if (result.status === 'done') {
        setPrompt('')
        await load()
      } else {
        setError(result.message ?? 'Serviço de imagem indisponível. Confira a chave em Configurações.')
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const file = data.get('file')
    if (!(file instanceof File) || file.size === 0) {
      setError('Escolha um arquivo para enviar.')
      return
    }
    setError(null)
    setUploading(true)
    try {
      await api.upload('/api/assets', data)
      form.reset()
      await load()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setUploading(false)
    }
  }

  // Sem confirmação: some na hora e o aviso oferece "Desfazer" por alguns segundos.
  const remove = (asset: Asset) => {
    setError(null)
    removeLater({
      id: asset.id,
      url: `/api/assets/${asset.id}`,
      message: `"${asset.name}" removido da Biblioteca.`,
      onCommitted: load
    })
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Biblioteca</h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Imagens, vídeos, áudios e documentos locais usados nos conteúdos, e mídia livre do Openverse.
          </p>
        </div>
        <Badge variant="secondary">{plural(visible.length, 'arquivo', 'arquivos')}</Badge>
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

      <Card>
        <CardHeader>
          <CardTitle>Gerar imagem</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 md:grid-cols-[14rem_minmax(0,1fr)_auto]"
            onSubmit={generate}
          >
            <Field
              htmlFor="image-provider"
              label="Serviço de imagem"
              hint="O manual gera uma arte simples no computador; os outros precisam da chave em Configurações."
            >
              <Select
                value={provider}
                onValueChange={(value) => value && setProvider(value)}
                items={providers.map((item) => ({
                  value: item.id,
                  label: item.available ? item.name : `${item.name} (não configurado)`
                }))}
              >
                <SelectTrigger id="image-provider" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {providers.map((item) => (
                    <SelectItem key={item.id} value={item.id} disabled={!item.available}>
                      {item.name} {item.available ? '' : '(não configurado)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              htmlFor="gen-prompt"
              label="Prompt / conceito"
            >
              <Textarea
                id="gen-prompt"
                rows={2}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
              />
            </Field>
            <FieldAction className="flex-col gap-1">
              <Button type="submit" disabled={generating || !prompt}>
                {generating ? 'Gerando…' : 'Gerar imagem'}
              </Button>
              {!prompt && !generating ? (
                <span className="text-xs text-muted-foreground">Descreva a imagem para gerar.</span>
              ) : null}
            </FieldAction>
          </form>
        </CardContent>
      </Card>

      <OpenverseSearch onImported={load} />

      <Card>
        <CardHeader>
          <CardTitle>Enviar arquivo</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 md:grid-cols-[minmax(0,1fr)_14rem_auto]"
            onSubmit={upload}
          >
            <Field
              htmlFor="asset-file"
              label="Arquivo"
              hint="Imagem, vídeo, áudio ou PDF até 50 MB. O tipo real é validado no upload."
            >
              <FileInput
                id="asset-file"
                name="file"
                accept="image/*,video/*,audio/*,application/pdf"
              />
            </Field>
            <Field
              htmlFor="asset-tags"
              label="Tags"
              hint="Separe por vírgula para filtrar a biblioteca depois."
            >
              <Input id="asset-tags" name="tags" placeholder="capa, thumbnail" />
            </Field>
            <FieldAction>
              <Button type="submit" disabled={uploading}>
                {uploading ? 'Enviando…' : 'Enviar'}
              </Button>
            </FieldAction>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-64 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : null}

      {!loading && visible.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum arquivo ainda. Envie um arquivo ou gere uma imagem acima para começar.
        </p>
      ) : null}

      {!loading && visible.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Buscar arquivos por nome ou tag"
              placeholder="Buscar por nome ou tag"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-9"
            />
          </div>
          <Segmented
            label="Tipo de arquivo"
            value={kind}
            onChange={setKind}
            options={KIND_FILTERS.map((item) => ({
              value: item.value,
              label: `${item.label} (${countFor(item.value)})`
            }))}
            className="max-w-full overflow-x-auto [scrollbar-width:none]"
            itemClassName="shrink-0 whitespace-nowrap"
          />
        </div>
      ) : null}

      {!loading && visible.length > 0 && shown.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum arquivo com esses filtros.{' '}
          <button
            type="button"
            className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => {
              setQuery('')
              setKind('all')
            }}
          >
            Limpar filtros
          </button>
        </p>
      ) : null}

      <section
        className={loading ? 'hidden' : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'}
        aria-label={filtering ? `${plural(shown.length, 'arquivo encontrado', 'arquivos encontrados')}` : 'Arquivos'}
      >
        {shown.map((asset) => (
          <Card key={asset.id}>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <CardTitle className="truncate text-base">{asset.name}</CardTitle>
              <Badge variant="outline">{KIND_LABEL[asset.kind] ?? asset.kind}</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {asset.kind === 'image' || asset.kind === 'thumbnail' ? (
                <img
                  src={`/api/assets/${asset.id}/file`}
                  alt={asset.name}
                  loading="lazy"
                  decoding="async"
                  className="h-40 w-full rounded-md border object-cover"
                />
              ) : (
                <div className="flex h-40 items-center justify-center rounded-md border text-sm text-muted-foreground">
                  Sem prévia
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{humanSize(asset.size)}</span>
                <span>·</span>
                <span title={asset.mime}>{fileTypeLabel(asset.mime)}</span>
                {humanCost(asset.costUsd) ? (
                  <>
                    <span>·</span>
                    <span>{humanCost(asset.costUsd)}</span>
                  </>
                ) : null}
                {humanDimensions(asset.width, asset.height) ? (
                  <>
                    <span>·</span>
                    <span>{humanDimensions(asset.width, asset.height)}</span>
                  </>
                ) : null}
                {humanDuration(asset.durationSeconds) ? (
                  <>
                    <span>·</span>
                    <span>{humanDuration(asset.durationSeconds)}</span>
                  </>
                ) : null}
                {asset.tags.map((tag) => (
                  <Badge key={tag} variant="secondary">
                    {tag}
                  </Badge>
                ))}
              </div>
              {asset.credit ? (
                <div className="space-y-1.5 rounded-md border bg-muted/40 p-2 text-xs">
                  <p className="text-muted-foreground">
                    Por <span className="font-medium text-foreground">{asset.credit.creator ?? 'autor desconhecido'}</span>
                    {' · '}
                    {asset.credit.licenseUrl ? (
                      <a
                        href={asset.credit.licenseUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline-offset-4 hover:underline"
                      >
                        {licenseLabel(asset.credit.license, asset.credit.licenseVersion)}
                      </a>
                    ) : (
                      licenseLabel(asset.credit.license, asset.credit.licenseVersion)
                    )}
                    {asset.credit.provider ? ` · ${asset.credit.provider}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const text = asset.credit?.attribution ?? ''
                        navigator.clipboard
                          .writeText(text)
                          .then(() => toast({ tone: 'success', message: 'Crédito copiado. Cole na descrição do vídeo.' }))
                          .catch(() => toast({ tone: 'error', message: 'Não foi possível copiar o crédito.' }))
                      }}
                    >
                      <Copy aria-hidden="true" />
                      Copiar crédito
                    </Button>
                    {asset.credit.landingUrl ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        nativeButton={false}
                        render={<a href={asset.credit.landingUrl} target="_blank" rel="noreferrer" />}
                      >
                        <ExternalLink aria-hidden="true" />
                        Original
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remover ${asset.name}`}
                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => remove(asset)}
              >
                Remover
              </Button>
            </CardContent>
          </Card>
        ))}
      </section>
    </main>
  )
}
