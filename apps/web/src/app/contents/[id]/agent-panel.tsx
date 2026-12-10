'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { AgentModel, AgentRun, AgentSkill } from '@saas/contracts'
import { FieldLabel } from '@/components/field-hint'
import { api, errorMessage } from '@/lib/api'
import { firstLine, modelLabel, skillLabel } from '@/lib/labels'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const MODELS: AgentModel[] = ['glm-5.3-flash', 'mimo-v2.6-flash']

/** Execuções listadas no Roteiro; o resto fica em /agentes. */
const RECENT_RUNS = 3

export function AgentPanel({ contentId }: { contentId: string }) {
  const [skills, setSkills] = useState<AgentSkill[]>([])
  const [runs, setRuns] = useState<AgentRun[]>([])
  const [skill, setSkill] = useState('scriptwriter')
  const [model, setModel] = useState<AgentModel>('glm-5.3-flash')
  const [prompt, setPrompt] = useState('')
  const [output, setOutput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  const load = useCallback(async () => {
    const [s, r] = await Promise.all([
      api.get<AgentSkill[]>('/api/agents/skills'),
      api.get<AgentRun[]>(`/api/agent-runs?contentId=${contentId}`)
    ])
    setSkills(s)
    setRuns(r)
  }, [contentId])

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)))
  }, [load])

  const run = async () => {
    setError(null)
    setOutput('')
    setRunning(true)
    try {
      const result = await api.post<AgentRun>('/api/agent-runs', {
        contentId,
        skill,
        model,
        prompt
      })
      setOutput(result.error ?? result.output)
      await load()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setRunning(false)
    }
  }

  const saveAsVersion = async () => {
    if (!output) return
    setError(null)
    try {
      await api.post(`/api/contents/${contentId}/scripts`, { body: output })
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Assistentes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <FieldLabel htmlFor="agent-skill" hint="Cada assistente é especializado num tipo de conteúdo (roteiro, conceito, prompt de imagem).">Assistente</FieldLabel>
            <Select
              value={skill}
              onValueChange={(value) => value && setSkill(value)}
              items={skills.map((item) => ({ value: item.id, label: skillLabel(item.id) }))}
            >
              <SelectTrigger id="agent-skill">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {skills.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {skillLabel(item.id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor="agent-model" hint="O rápido serve para texto; o multimodal também entende imagens.">Modelo</FieldLabel>
            <Select
              value={model}
              onValueChange={(value) => value && setModel(value as AgentModel)}
              items={MODELS.map((item) => ({ value: item, label: modelLabel(item) }))}
            >
              <SelectTrigger id="agent-model">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {modelLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <FieldLabel htmlFor="agent-prompt" hint="Descreva o que você quer; o assistente responde em texto.">Pedido</FieldLabel>
          <Textarea
            id="agent-prompt"
            rows={3}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Ex.: roteiro de 30s sobre o produto X para TikTok"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={run} disabled={running || !prompt.trim()}>
            {running ? 'Executando…' : 'Executar'}
          </Button>
          {!prompt.trim() && !running ? (
            <span className="self-center text-xs text-muted-foreground">
              Escreva um pedido para executar.
            </span>
          ) : null}
          {output ? (
            <Button variant="outline" onClick={saveAsVersion}>
              Salvar como versão de roteiro
            </Button>
          ) : null}
        </div>

        {error ? <p className="text-sm text-destructive whitespace-pre-wrap">{error}</p> : null}

        {output ? (
          <div className="space-y-1">
            <Label>Saída</Label>
            <pre className="max-h-72 overflow-auto rounded-md border bg-muted/40 p-3 text-xs whitespace-pre-wrap">
              {output}
            </pre>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label>Execuções recentes</Label>
            {runs.length > RECENT_RUNS ? (
              <Link href="/agentes" className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                Ver todas ({runs.length})
              </Link>
            ) : null}
          </div>
          {runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma execução nesta edição ainda.</p>
          ) : null}
          {/* Só as últimas: o histórico completo fica em Assistentes e não empurra o Storyboard. */}
          {runs.slice(0, RECENT_RUNS).map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge variant="outline">{skillLabel(item.skill)}</Badge>
                <span className="text-muted-foreground">{modelLabel(item.model)}</span>
                <span className="text-subtle-foreground">{new Date(item.createdAt).toLocaleString('pt-BR')}</span>
                {item.status !== 'done' ? (
                  <span className="max-w-xs truncate text-destructive" title={item.error ?? ''}>
                    Falhou: {firstLine(item.error) || 'sem detalhe'}
                  </span>
                ) : null}
              </span>
              <Button variant="ghost" size="sm" onClick={() => setOutput(item.error ?? item.output)}>
                Ver saída
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
