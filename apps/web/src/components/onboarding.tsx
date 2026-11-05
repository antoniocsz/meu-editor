'use client'

import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const STORAGE_KEY = 'meu-editor:onboarding-dismissed'

export interface OnboardingCounts {
  brands: number
  products: number
  campaigns: number
  contents: number
}

const STEPS = [
  {
    key: 'brands',
    label: 'Marca',
    description: 'Nome, tom e identidade que tudo abaixo herda.',
    href: '#card-brands'
  },
  {
    key: 'products',
    label: 'Produto',
    description: 'O que você divulga, ligado a uma marca.',
    href: '#card-products'
  },
  {
    key: 'campaigns',
    label: 'Campanha',
    description: 'Objetivo, público e canais de um produto.',
    href: '#card-campaigns'
  },
  {
    key: 'contents',
    label: 'Conteúdo',
    description: 'O vídeo/post que recebe roteiro, assets e render.',
    href: '#card-contents'
  }
] as const

export function Onboarding({ counts }: { counts: OnboardingCounts }) {
  // Começa escondido para não piscar antes de ler o localStorage no cliente.
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    setDismissed(window.localStorage.getItem(STORAGE_KEY) === '1')
  }, [])

  const steps = STEPS.map((step) => ({ ...step, done: counts[step.key] > 0 }))
  const completed = steps.filter((step) => step.done).length
  const currentIndex = steps.findIndex((step) => !step.done)

  if (dismissed || completed === steps.length) return null

  const dismiss = () => {
    window.localStorage.setItem(STORAGE_KEY, '1')
    setDismissed(true)
  }

  return (
    <section
      aria-labelledby="onboarding-title"
      className="rounded-xl border border-border/80 bg-card p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="onboarding-title" className="text-sm font-semibold">
            Comece por aqui
          </h2>
          <p className="text-xs text-muted-foreground">
            O estúdio funciona em camadas: cada etapa libera a próxima.
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Fechar guia de primeiros passos" onClick={dismiss}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step.key}>
            <a
              href={step.href}
              aria-current={index === currentIndex ? 'step' : undefined}
              className={cn(
                'group block rounded-lg border p-3 text-sm transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                step.done && 'border-emerald-500/30 bg-emerald-500/5',
                index === currentIndex && 'border-primary/60 bg-primary/5'
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <span
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full border text-[11px]',
                    step.done
                      ? 'border-emerald-500 bg-emerald-500 text-black'
                      : index === currentIndex
                        ? 'border-primary text-primary'
                        : 'border-border text-muted-foreground'
                  )}
                  aria-hidden="true"
                >
                  {step.done ? <Check className="size-3" /> : index + 1}
                </span>
                {step.label}
                {index === currentIndex ? (
                  <Badge className="ml-auto border-primary/30 bg-primary/10 text-primary">próximo</Badge>
                ) : null}
              </span>
              <span className="mt-1 block pl-7 text-xs text-muted-foreground">{step.description}</span>
            </a>
          </li>
        ))}
      </ol>

      <div className="mt-4 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${(completed / steps.length) * 100}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {completed} de {steps.length} etapas concluídas
        </p>
      </div>
    </section>
  )
}
