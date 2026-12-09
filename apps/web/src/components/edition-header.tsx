'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Content, ContentFormat, ContentStatus } from '@saas/contracts'
import { api } from '@/lib/api'
import { ContentFlow, type ContentFlowStep } from '@/components/content-flow'
import { Badge } from '@/components/ui/badge'

/** Largura única das três etapas da edição: o cabeçalho não "pula" ao trocar de etapa. */
export const EDITION_PAGE_CLASS = 'mx-auto max-w-7xl space-y-6 p-6'

const FORMAT_LABEL: Record<ContentFormat, string> = {
  video: 'Vídeo',
  image: 'Imagem',
  thumbnail: 'Thumbnail',
  carousel: 'Carrossel',
  post: 'Post'
}

const STATUS_LABEL: Record<ContentStatus, string> = {
  draft: 'rascunho',
  in_progress: 'em andamento',
  ready: 'pronto',
  exported: 'exportado'
}

/**
 * Cabeçalho comum de Roteiro, Thumbnail e Vídeo: onde estou (Edições › título), o que é
 * (formato e status), as etapas e as ações da tela à direita.
 * Recebe `content` quando a página já o carregou; senão busca sozinho.
 */
export function EditionHeader({
  contentId,
  current,
  content: provided,
  detail,
  actions
}: {
  contentId: string
  current: ContentFlowStep
  content?: Content | null
  detail?: string
  actions?: React.ReactNode
}) {
  const [fetched, setFetched] = useState<Content | null>(null)
  const content = provided ?? fetched

  useEffect(() => {
    if (provided !== undefined) return
    let active = true
    api
      .get<Content>(`/api/contents/${contentId}`)
      .then((value) => {
        if (active) setFetched(value)
      })
      // O título é contexto: se falhar, a página continua utilizável com o nome genérico.
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [contentId, provided])

  return (
    <header className="space-y-3">
      <nav aria-label="Você está em" className="text-sm text-muted-foreground">
        <ol className="flex min-w-0 items-center gap-1">
          <li>
            <Link
              href="/"
              className="rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Edições
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li className="min-w-0 truncate" aria-current="page">
            {content?.title ?? 'Edição'}
          </li>
        </ol>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {content?.title ?? (
              <span className="inline-block h-7 w-64 max-w-full animate-pulse rounded-md bg-muted/60 align-middle" />
            )}
          </h1>
          {content ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {FORMAT_LABEL[content.format]}
              <Badge variant="outline">{STATUS_LABEL[content.status]}</Badge>
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      <ContentFlow contentId={contentId} current={current} {...(detail ? { detail } : {})} />
    </header>
  )
}
