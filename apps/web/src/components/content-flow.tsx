'use client'

import Link from 'next/link'
import { ArrowRight, BookOpen, Film, Image as ImageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ContentFlowStep = 'roteiro' | 'thumbnail' | 'video'

const STEPS = [
  { key: 'roteiro', label: 'Roteiro e cenas', icon: BookOpen },
  { key: 'thumbnail', label: 'Thumbnail', icon: ImageIcon },
  { key: 'video', label: 'Vídeo', icon: Film }
] as const

function hrefFor(contentId: string, step: ContentFlowStep) {
  if (step === 'roteiro') return `/contents/${contentId}`
  return `/contents/${contentId}/${step === 'thumbnail' ? 'thumbnails' : 'videos'}`
}

export function ContentFlow({
  contentId,
  current,
  detail
}: {
  contentId: string
  current: ContentFlowStep
  detail?: string
}) {
  const index = STEPS.findIndex((step) => step.key === current)
  const next = STEPS[index + 1]

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/60 px-3 py-2">
      <nav aria-label="Etapas do conteúdo">
        <ol className="flex flex-wrap items-center gap-1">
          {STEPS.map((step, stepIndex) => {
            const active = step.key === current
            return (
              <li key={step.key} className="flex items-center">
                <Link
                  href={hrefFor(contentId, step.key)}
                  aria-current={active ? 'step' : undefined}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active && 'bg-accent font-medium text-accent-foreground'
                  )}
                >
                  <span
                    className={cn(
                      'grid size-5 place-items-center rounded-full border text-[11px]',
                      active ? 'border-primary text-primary' : 'border-border'
                    )}
                    aria-hidden="true"
                  >
                    {stepIndex + 1}
                  </span>
                  <step.icon className="size-3.5" aria-hidden="true" />
                  {step.label}
                </Link>
                {stepIndex < STEPS.length - 1 ? (
                  <span className="px-0.5 text-muted-foreground/60" aria-hidden="true">
                    /
                  </span>
                ) : null}
              </li>
            )
          })}
        </ol>
      </nav>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        {detail ? <span>{detail}</span> : null}
        {next ? (
          <Link
            href={hrefFor(contentId, next.key)}
            className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline"
          >
            Próximo: {next.label}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </div>
  )
}
