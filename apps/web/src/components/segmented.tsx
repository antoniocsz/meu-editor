'use client'

import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type SegmentedOption<T extends string> = {
  value: T
  label: ReactNode
  /** Nome acessível quando `label` não é texto (ícone, amostra de fonte). */
  ariaLabel?: string
}

/**
 * Escolha única entre poucas opções, todas à vista (em vez de abrir um select).
 * Semântica de radiogroup: Tab entra no item marcado e as setas trocam a opção.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  labelledBy,
  disabled,
  className,
  itemClassName
}: {
  value: T
  options: SegmentedOption<T>[]
  onChange: (value: T) => void
  label?: string
  labelledBy?: string
  disabled?: boolean
  className?: string
  itemClassName?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    const option = options[next]
    if (!option) return
    onChange(option.value)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-disabled={disabled || undefined}
      className={cn('flex gap-1 rounded-lg bg-popover p-1', disabled && 'opacity-50', className)}
    >
      {options.map((option, index) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            ref={(element) => {
              refs.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.ariaLabel}
            tabIndex={checked ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed',
              checked
                ? 'bg-secondary font-medium text-foreground shadow-sm ring-1 ring-input'
                : 'text-muted-foreground hover:text-foreground',
              itemClassName
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
