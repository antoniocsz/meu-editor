import type { ReactNode } from 'react'
import { FieldLabel } from '@/components/field-hint'
import { cn } from '@/lib/utils'

/**
 * Coluna de formulário: label no topo e controle logo abaixo. Em um grid, as
 * labels de todas as colunas ficam alinhadas, independente da altura do controle.
 */
export function Field({
  htmlFor,
  label,
  hint,
  className,
  children
}: {
  htmlFor: string
  label: ReactNode
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <FieldLabel htmlFor={htmlFor} hint={hint}>
        {label}
      </FieldLabel>
      {children}
    </div>
  )
}

/**
 * Reserva a altura da label (16px) + gap (4px) para que o botão de submit
 * alinhe com o topo do controle, e não com o fundo da coluna.
 */
export function FieldAction({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('flex items-start md:pt-5', className)}>{children}</div>
}
