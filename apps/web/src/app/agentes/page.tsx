'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, ChevronDown } from 'lucide-react'
import type { AgentRun } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { firstLine, modelLabel, skillLabel as skillName } from '@/lib/labels'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

const ALL_SKILLS = 'todas'

function ListSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="h-14 animate-pulse rounded-md bg-muted/60" />
      ))}
    </div>
  )
}

export default function AgentsPage() {
  const [runs, setRuns] = useState<AgentRun[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [skill, setSkill] = useState(ALL_SKILLS)

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      setRuns(await api.get<AgentRun[]>('/api/agent-runs?limit=50'))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const skills = useMemo(
    () =>
      Array.from(new Set(runs.map((run) => run.skill))).sort((a, b) => a.localeCompare(b)),
    [runs]
  )
  const visible = skill === ALL_SKILLS ? runs : runs.filter((run) => run.skill === skill)
  const skillItems = [
    { value: ALL_SKILLS, label: 'Todos os assistentes' },
    ...skills.map((item) => ({ value: item, label: skillName(item) }))
  ]

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Assistentes</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Histórico das execuções dos assistentes em todas as edições. As mais recentes
            aparecem primeiro.
          </p>
        </div>
        {loading ? null : (
          <Badge variant="secondary">
            {runs.length} {runs.length === 1 ? 'execução' : 'execuções'}
          </Badge>
        )}
      </header>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-3 rounded-lg border border-destructive/40 bg-destructive-soft p-3 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium text-destructive">Não foi possível carregar o histórico</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Tentar de novo
          </Button>
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Execuções</CardTitle>
            <p className="text-xs text-muted-foreground">
              Últimas 50 execuções registradas.
            </p>
          </div>
          {runs.length > 0 ? (
            <Field
              htmlFor="agent-skill-filter"
              label="Assistente"
              hint="Mostra apenas as execuções do assistente escolhido."
              className="w-full sm:w-56"
            >
              <Select
                value={skill}
                onValueChange={(value) => value && setSkill(value)}
                items={skillItems}
              >
                <SelectTrigger id="agent-skill-filter" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {skillItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
        </CardHeader>

        <CardContent>
          {loading ? (
            <ListSkeleton />
          ) : error && runs.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              O histórico não carregou. Use “Tentar de novo” acima.
            </p>
          ) : runs.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-8 text-center">
              <p className="text-sm font-medium">Nenhuma execução registrada ainda.</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Abra uma edição, entre em “Roteiro e cenas” e execute um assistente no cartão Assistentes.
                O histórico aparece aqui.
              </p>
              <Link
                href="/"
                className={buttonVariants({ variant: 'outline', size: 'sm', className: 'mt-3' })}
              >
                Abrir edições
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : visible.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              Nenhuma execução de “{skillName(skill)}”.{' '}
              <button
                type="button"
                className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setSkill(ALL_SKILLS)}
              >
                Limpar filtro
              </button>
            </p>
          ) : (
            <ul className="divide-y">
              {visible.map((run) => (
                <li key={run.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="text-sm font-medium">{skillName(run.skill)}</span>
                    <span className="text-xs text-muted-foreground" title={run.model}>
                      {modelLabel(run.model)}
                    </span>
                    <span
                      className={
                        run.status === 'done'
                          ? 'inline-flex h-6 items-center rounded-full bg-success-soft px-2.5 text-xs font-medium text-success-foreground'
                          : 'inline-flex h-6 items-center rounded-full bg-destructive-soft px-2.5 text-xs font-medium text-destructive'
                      }
                    >
                      {run.status === 'done' ? 'Concluída' : 'Falhou'}
                    </span>
                    <time dateTime={run.createdAt} className="text-xs text-muted-foreground">
                      {new Date(run.createdAt).toLocaleString('pt-BR')}
                    </time>
                    {run.contentId ? (
                      <Link
                        href={`/contents/${run.contentId}`}
                        className="text-xs font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        Abrir edição
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">Sem edição</span>
                    )}
                  </div>
                  {run.status !== 'done' && firstLine(run.error) ? (
                    <p className="mt-1 truncate text-xs text-destructive" title={run.error ?? ''}>
                      {firstLine(run.error)}
                    </p>
                  ) : null}

                  <details className="group mt-2">
                    <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-8 [&::-webkit-details-marker]:hidden">
                      Ver saída
                      <ChevronDown
                        className="size-3.5 transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="mt-2 space-y-2">
                      {run.error ? (
                        <p className="whitespace-pre-wrap rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                          {run.error}
                        </p>
                      ) : null}
                      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/40 p-3 text-xs">
                        {run.output || 'Sem saída registrada.'}
                      </pre>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
