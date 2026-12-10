'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastOptions {
  message: string
  tone?: ToastTone
  /** Botão no aviso (ex.: "Desfazer"); clicar também fecha o aviso. */
  action?: { label: string; onClick: () => void }
  /** Em ms; padrão 4 s (6 s com ação, para dar tempo de clicar). */
  duration?: number
}

interface ToastItem extends ToastOptions {
  id: number
}

interface ToastApi {
  toast: (options: ToastOptions) => number
  dismiss: (id: number) => void
}

const ToastContext = createContext<ToastApi | null>(null)

/** Avisos curtos de confirmação no canto da tela, lidos por leitor de tela (aria-live). */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (options: ToastOptions) => {
      const id = nextId.current++
      // Três avisos no máximo: o mais antigo sai primeiro.
      setItems((current) => [...current.slice(-2), { ...options, id }])
      const duration = options.duration ?? (options.action ? 6000 : 4000)
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration)
      )
      return id
    },
    [dismiss]
  )

  useEffect(() => {
    const map = timers.current
    return () => map.forEach((timer) => clearTimeout(timer))
  }, [])

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-center gap-3 rounded-xl border bg-popover px-4 py-3 text-sm shadow-lg shadow-black/40',
              item.tone === 'error' && 'border-destructive/40'
            )}
          >
            {item.tone === 'error' ? (
              <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
            ) : item.tone === 'success' ? (
              <Check className="size-4 shrink-0 text-success" aria-hidden="true" />
            ) : null}
            <p className="min-w-0 flex-1">{item.message}</p>
            {item.action ? (
              <button
                type="button"
                className="shrink-0 rounded-md px-2 py-1 font-semibold text-primary outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  item.action?.onClick()
                  dismiss(item.id)
                }}
              >
                {item.action.label}
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Fechar aviso"
              className="shrink-0 rounded-md p-1 text-subtle-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => dismiss(item.id)}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast precisa do ToastProvider (app/layout.tsx)')
  return context
}
