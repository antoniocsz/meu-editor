'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'

const STORAGE_KEY = 'meu-editor:onboarding-dismissed'

/** Uma linha de orientação descartável — não repete a escada de cadastro. */
export function Onboarding() {
  // Começa escondido para não piscar antes de ler o localStorage no cliente.
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    setDismissed(window.localStorage.getItem(STORAGE_KEY) === '1')
  }, [])

  if (dismissed) return null

  const dismiss = () => {
    window.localStorage.setItem(STORAGE_KEY, '1')
    setDismissed(true)
  }

  return (
    <section
      aria-label="Dica de primeiros passos"
      className="flex items-center gap-3 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
    >
      <p className="flex-1">
        Título e formato bastam para começar. Marca, produto e campanha são contexto opcional e
        ficam em{' '}
        <a
          href="#contexto-marketing"
          className="font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          contexto de marketing
        </a>
        .
      </p>
      <Button variant="ghost" size="icon-sm" aria-label="Fechar dica" onClick={dismiss}>
        <X className="size-4" aria-hidden="true" />
      </Button>
    </section>
  )
}
