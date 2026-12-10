'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Content, ContentFormat, ContentStatus } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { ContentFlow, type ContentFlowStep } from '@/components/content-flow'
import { CONTENT_STATUSES, CONTENT_STATUS_LABEL, StatusBadge } from '@/components/status-badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/** Largura única das três etapas da edição: o cabeçalho não "pula" ao trocar de etapa. */
export const EDITION_PAGE_CLASS = 'mx-auto max-w-7xl space-y-6 p-6'

export const FORMAT_LABEL: Record<ContentFormat, string> = {
  video: 'Vídeo',
  image: 'Imagem',
  thumbnail: 'Thumbnail',
  carousel: 'Carrossel',
  post: 'Post'
}

/**
 * Cabeçalho comum de Roteiro, Thumbnail e Vídeo: onde estou (Edições › título), o que é
 * (formato e status), as etapas e as ações da tela à direita.
 * O status muda aqui, dentro da edição — na lista da home ele é só leitura (evita troca
 * acidental com um clique).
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
  const [status, setStatus] = useState<ContentStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const content = provided ?? fetched
  const currentStatus = status ?? content?.status ?? null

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

  const changeStatus = async (next: ContentStatus) => {
    const previous = currentStatus
    setStatus(next)
    setStatusError(null)
    try {
      await api.patch(`/api/contents/${contentId}`, { status: next })
    } catch (err) {
      setStatus(previous)
      setStatusError(`Não foi possível mudar o status: ${errorMessage(err)}`)
    }
  }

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
        <div className="min-w-0 space-y-2">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {content?.title ?? (
              <span className="inline-block h-7 w-64 max-w-full animate-pulse rounded-md bg-muted align-middle" />
            )}
          </h1>
          {content && currentStatus ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{FORMAT_LABEL[content.format]}</span>
              <span aria-hidden="true">·</span>
              <Select
                value={currentStatus}
                onValueChange={(value) => {
                  if (value && value !== currentStatus) void changeStatus(value as ContentStatus)
                }}
                items={CONTENT_STATUSES.map((item) => ({
                  value: item,
                  label: CONTENT_STATUS_LABEL[item]
                }))}
              >
                <SelectTrigger
                  size="sm"
                  aria-label={`Status: ${CONTENT_STATUS_LABEL[currentStatus]}. Alterar status`}
                  className="h-7 border-transparent bg-transparent px-1 dark:bg-transparent"
                >
                  <SelectValue>
                    {() => <StatusBadge status={currentStatus} />}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {CONTENT_STATUSES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {CONTENT_STATUS_LABEL[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {statusError ? (
            <p role="alert" className="text-sm text-destructive">
              {statusError}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      <ContentFlow contentId={contentId} current={current} {...(detail ? { detail } : {})} />
    </header>
  )
}
