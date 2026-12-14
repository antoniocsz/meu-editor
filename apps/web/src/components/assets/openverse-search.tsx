'use client'

import { useState, type FormEvent } from 'react'
import { ExternalLink, Image as ImageIcon, Loader2, Music, Search } from 'lucide-react'
import {
  licenseLabel,
  type Asset,
  type OpenverseKind,
  type OpenverseResult,
  type OpenverseSearchResult
} from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { plural } from '@/lib/format'
import { Segmented } from '@/components/segmented'
import { useToast } from '@/components/toast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldLabel } from '@/components/field-hint'
import { Input } from '@/components/ui/input'

const KIND_OPTIONS: { value: OpenverseKind; label: string }[] = [
  { value: 'image', label: 'Imagens' },
  { value: 'audio', label: 'Músicas' }
]

function duration(seconds: number | null) {
  if (!seconds) return null
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * Busca de mídia com licença aberta no Openverse. A busca e o download passam pela API local, que
 * guarda autoria e licença no arquivo importado.
 */
export function OpenverseSearch({ onImported }: { onImported: (asset: Asset) => void | Promise<void> }) {
  const { toast } = useToast()
  const [kind, setKind] = useState<OpenverseKind>('image')
  const [query, setQuery] = useState('')
  const [commercial, setCommercial] = useState(true)
  const [result, setResult] = useState<OpenverseSearchResult | null>(null)
  const [searchedKind, setSearchedKind] = useState<OpenverseKind>('image')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState<Set<string>>(new Set())
  const [imported, setImported] = useState<Set<string>>(new Set())

  const search = async (page = 1, nextKind = kind) => {
    const term = query.trim()
    if (!term) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ kind: nextKind, q: term, page: String(page), commercial: commercial ? '1' : '0' })
      const data = await api.get<OpenverseSearchResult>(`/api/openverse/search?${params}`, { timeoutMs: 30_000 })
      setResult(page === 1 || !result ? data : { ...data, results: [...result.results, ...data.results] })
      setSearchedKind(nextKind)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void search(1)
  }

  const importItem = async (item: OpenverseResult) => {
    setImporting((current) => new Set(current).add(item.id))
    try {
      const asset = await api.post<Asset>('/api/openverse/import', { kind: item.kind, id: item.id }, { timeoutMs: 120_000 })
      setImported((current) => new Set(current).add(item.id))
      await onImported(asset)
      toast({ tone: 'success', message: `"${asset.name}" entrou na Biblioteca com o crédito do autor.` })
    } catch (err) {
      toast({ tone: 'error', message: `Não foi possível importar: ${errorMessage(err)}` })
    } finally {
      setImporting((current) => {
        const next = new Set(current)
        next.delete(item.id)
        return next
      })
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Buscar mídia livre</CardTitle>
        <p className="text-sm text-muted-foreground">
          Imagens e músicas com licença aberta do{' '}
          <a
            href="https://openverse.org"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Openverse
          </a>
          . O autor e a licença ficam guardados no arquivo para você creditar no vídeo.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
          <Segmented
            label="Tipo de mídia"
            value={kind}
            options={KIND_OPTIONS}
            onChange={(value) => {
              setKind(value)
              if (result && query.trim()) void search(1, value)
            }}
          />
          <div className="relative min-w-56 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="O que procurar no Openverse"
              placeholder={kind === 'image' ? 'Ex.: café, cidade à noite, montanha' : 'Ex.: lofi, piano, aplausos'}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="pl-9"
            />
          </div>
          <Button type="submit" disabled={loading || !query.trim()}>
            {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Buscar
          </Button>
          <div className="flex min-h-9 basis-full items-center gap-2">
            <input
              id="openverse-commercial"
              type="checkbox"
              checked={commercial}
              onChange={(event) => setCommercial(event.target.checked)}
              className="size-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <FieldLabel htmlFor="openverse-commercial">
              Só o que posso usar em vídeo comercial e modificar
            </FieldLabel>
          </div>
        </form>

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {result ? (
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {result.total === 0
              ? 'Nada encontrado. Tente outras palavras (em inglês costuma achar mais).'
              : `${plural(result.total, 'resultado', 'resultados')} · mostrando ${result.results.length}`}
          </p>
        ) : null}

        {result && result.results.length > 0 ? (
          <ul
            className={
              searchedKind === 'image' ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4' : 'grid gap-3 md:grid-cols-2'
            }
            aria-label="Resultados do Openverse"
          >
            {result.results.map((item) => {
              const busy = importing.has(item.id)
              const done = imported.has(item.id)
              return (
                <li key={item.id} className="flex flex-col gap-2 rounded-lg border p-2">
                  {item.kind === 'image' ? (
                    <img
                      src={`/api/openverse/image/${item.id}/thumb`}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="h-32 w-full rounded-md bg-muted object-cover"
                    />
                  ) : null}
                  <div className="flex min-w-0 items-start gap-2">
                    {item.kind === 'audio' ? (
                      <Music className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={item.title}>
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.creator ?? 'Autor desconhecido'}
                        {item.provider ? ` · ${item.provider}` : ''}
                        {duration(item.durationSeconds) ? ` · ${duration(item.durationSeconds)}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="mt-auto flex items-center gap-2">
                    <Badge variant="outline">{licenseLabel(item.license, item.licenseVersion)}</Badge>
                    {item.landingUrl ? (
                      <a
                        href={item.landingUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Abrir a página original de ${item.title}`}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <ExternalLink className="size-4" aria-hidden="true" />
                      </a>
                    ) : null}
                    <Button
                      size="sm"
                      variant={done ? 'ghost' : 'outline'}
                      className="ml-auto"
                      disabled={busy || done}
                      onClick={() => void importItem(item)}
                    >
                      {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                      {done ? 'Importado' : busy ? 'Importando…' : 'Importar'}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : null}

        {result && result.page < result.pageCount ? (
          <Button variant="outline" disabled={loading} onClick={() => void search(result.page + 1, searchedKind)}>
            Mostrar mais
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}
