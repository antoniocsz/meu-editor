'use client'

import { Info } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/** Ícone “?” com explicação do campo, acessível por hover e por teclado. */
export function FieldHint({ text, className }: { text: string; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={150}
        aria-label={`Ajuda: ${text}`}
        className={cn(
          'inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className
        )}
      >
        <Info className="size-3.5" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  )
}

export function FieldLabel({
  htmlFor,
  hint,
  children
}: {
  htmlFor?: string
  /** Só para termo ou regra que não é óbvia; campo autoexplicativo fica sem o (i). */
  hint?: string | undefined
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-4 items-center gap-1.5">
      <Label htmlFor={htmlFor}>{children}</Label>
      {hint ? <FieldHint text={hint} /> : null}
    </div>
  )
}
