import { Check } from 'lucide-react'
import type { ContentStatus } from '@saas/contracts'
import { cn } from '@/lib/utils'

export const CONTENT_STATUSES: ContentStatus[] = ['draft', 'in_progress', 'ready', 'exported']

export const CONTENT_STATUS_LABEL: Record<ContentStatus, string> = {
  draft: 'Rascunho',
  in_progress: 'Em andamento',
  ready: 'Pronto',
  exported: 'Exportado'
}

const TONE: Record<ContentStatus, { pill: string; dot: string }> = {
  draft: { pill: 'bg-muted text-muted-foreground', dot: 'bg-subtle-foreground' },
  in_progress: { pill: 'bg-info-soft text-info-foreground', dot: 'bg-info' },
  ready: { pill: 'bg-success-soft text-success-foreground', dot: 'bg-success' },
  exported: { pill: 'bg-warning-soft text-warning-foreground', dot: '' }
}

/** Status da edição: cor + ponto (ou check) + texto — a cor nunca é o único sinal. */
export function StatusBadge({ status, className }: { status: ContentStatus; className?: string }) {
  const tone = TONE[status]
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
        tone.pill,
        className
      )}
    >
      {status === 'exported' ? (
        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
      ) : (
        <span className={cn('size-1.5 rounded-full', tone.dot)} aria-hidden="true" />
      )}
      {CONTENT_STATUS_LABEL[status]}
    </span>
  )
}
