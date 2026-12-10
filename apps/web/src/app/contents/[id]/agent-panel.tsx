'use client'

import { useCallback, useEffect, useState } from 'react'
import type { AgentModel, AgentRun, AgentSkill } from '@saas/contracts'
import { FieldLabel } from '@/components/field-hint'
import { api, errorMessage } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const MODELS: AgentModel[] = ['glm-5.3-flash', 'mimo-v2.6-flash']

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
            <FieldLabel htmlFor="agent-skill" hint="Define o tipo de conteúdo que o agente gera (roteiro, conceito, prompt).">Skill</FieldLabel>
            <Select
              value={skill}
              onValueChange={(value) => value && setSkill(value)}
              items={skills.map((item) => ({ value: item.id, label: item.name }))}
            >
              <SelectTrigger id="agent-skill">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {skills.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor="agent-model" hint="Modelo usado na geração; afeta custo, velocidade e qualidade.">Modelo</FieldLabel>
            <Select
              value={model}
              onValueChange={(value) => value && setModel(value as AgentModel)}
              items={MODELS.map((item) => ({ value: item, label: item }))}
            >
              <SelectTrigger id="agent-model">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <FieldLabel htmlFor="agent-prompt" hint="Descreva o que você quer; o agente responde em texto, sem executar ferramentas.">Pedido</FieldLabel>
          <Textarea
            id="agent-prompt"
            rows={3}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Ex.: roteiro de 30s sobre o produto X para TikTok"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={run} disabled={running || !prompt}>
            {running ? 'executando…' : 'Executar'}
          </Button>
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
          <Label>Execuções recentes</Label>
          {runs.length === 0 ? <p className="text-sm text-muted-foreground">nenhuma</p> : null}
          {runs.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs">
              <span>
                <Badge variant="outline">{item.skill}</Badge> {item.model}{' '}
                <span className="text-muted-foreground">{new Date(item.createdAt).toLocaleString('pt-BR')}</span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setOutput(item.output)}>
                ver saída
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
