'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { Content, Script, ScriptStatus, Scene } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { AgentPanel } from './agent-panel'
import { FieldLabel } from '@/components/field-hint'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const SCRIPT_STATUS: ScriptStatus[] = ['draft', 'review', 'approved']
const SCRIPT_LABEL: Record<ScriptStatus, string> = {
  draft: 'rascunho',
  review: 'em revisão',
  approved: 'aprovado'
}

function confirmDelete(name: string, cascades: string[] = []): boolean {
  const impact = cascades.length ? `\n\nTambém serão apagados:\n- ${cascades.join('\n- ')}` : ''
  return window.confirm(`Remover "${name}"?${impact}\n\nEssa ação não pode ser desfeita.`)
}

function ScriptCard({
  script,
  onChanged
}: {
  script: Script
  onChanged: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setError(null)
    try {
      await api.patch(`/api/scripts/${script.id}`, {
        hook: data.get('hook'),
        body: data.get('body'),
        cta: data.get('cta')
      })
      setEditing(false)
      await onChanged()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-base">
          Versão {script.version}
          <Badge variant="outline">{SCRIPT_LABEL[script.status]}</Badge>
        </CardTitle>
        <div className="flex items-center gap-2">
          <Select
            value={script.status}
            onValueChange={async (value) => {
              try {
                await api.patch(`/api/scripts/${script.id}`, { status: value })
                await onChanged()
              } catch (err) {
                setError(errorMessage(err))
              }
            }}
            items={SCRIPT_STATUS.map((status) => ({ value: status, label: SCRIPT_LABEL[status] }))}
          >
            <SelectTrigger className="h-8 w-32" aria-label={`Status do roteiro v${script.version}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCRIPT_STATUS.map((status) => (
                <SelectItem key={status} value={status}>
                  {SCRIPT_LABEL[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => setEditing((v) => !v)}>
            {editing ? 'fechar' : 'editar'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              if (!confirmDelete(`roteiro v${script.version}`, ['todas as cenas deste roteiro'])) return
              try {
                await api.delete(`/api/scripts/${script.id}`)
                await onChanged()
              } catch (err) {
                setError(errorMessage(err))
              }
            }}
          >
            remover
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {error ? <p className="text-destructive">{error}</p> : null}
        {editing ? (
          <form className="space-y-3" onSubmit={save}>
            <div className="space-y-1">
              <FieldLabel htmlFor={`hook-${script.id}`} hint="Primeiros segundos: a frase que prende a atenção.">Hook</FieldLabel>
              <Textarea id={`hook-${script.id}`} name="hook" defaultValue={script.hook} rows={2} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor={`body-${script.id}`} hint="Desenvolvimento do roteiro, em linguagem natural.">Corpo</FieldLabel>
              <Textarea id={`body-${script.id}`} name="body" defaultValue={script.body} rows={6} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor={`cta-${script.id}`} hint="Chamada para ação no final (ex.: saiba mais, compre agora).">CTA</FieldLabel>
              <Textarea id={`cta-${script.id}`} name="cta" defaultValue={script.cta} rows={2} />
            </div>
            <Button type="submit">Salvar</Button>
          </form>
        ) : (
          <div className="space-y-2 whitespace-pre-wrap">
            <p>
              <span className="text-muted-foreground">Hook: </span>
              {script.hook || '—'}
            </p>
            <p>
              <span className="text-muted-foreground">Corpo: </span>
              {script.body || '—'}
            </p>
            <p>
              <span className="text-muted-foreground">CTA: </span>
              {script.cta || '—'}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function ContentPage() {
  const params = useParams<{ id: string }>()
  const contentId = params.id
  const [content, setContent] = useState<Content | null>(null)
  const [scripts, setScripts] = useState<Script[]>([])
  const [scenes, setScenes] = useState<Scene[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [c, s, sc] = await Promise.all([
      api.get<Content>(`/api/contents/${contentId}`),
      api.get<Script[]>(`/api/contents/${contentId}/scripts`),
      api.get<Scene[]>(`/api/contents/${contentId}/scenes`)
    ])
    setContent(c)
    setScripts(s)
    setScenes(sc)
  }, [contentId])

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)))
  }, [load])

  const createScript = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setError(null)
    try {
      await api.post(`/api/contents/${contentId}/scripts`, {
        hook: data.get('hook'),
        body: data.get('body'),
        cta: data.get('cta')
      })
      form.reset()
      await load()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const createScene = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setError(null)
    try {
      await api.post(`/api/contents/${contentId}/scenes`, {
        title: data.get('title'),
        visual: data.get('visual'),
        dialogue: data.get('dialogue'),
        durationSeconds: Number(data.get('durationSeconds') ?? 0)
      })
      form.reset()
      await load()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const move = async (index: number, direction: -1 | 1) => {
    const next = [...scenes]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    const current = next[index]
    const swap = next[target]
    if (!current || !swap) return
    next[index] = swap
    next[target] = current
    setError(null)
    try {
      await api.put(`/api/contents/${contentId}/scenes/order`, {
        ids: next.map((scene) => scene.id)
      })
      await load()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link className="text-sm text-muted-foreground underline-offset-4 hover:underline" href="/">
            ← voltar ao estúdio
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{content?.title ?? 'Conteúdo'}</h1>
          {content ? (
            <>
              <p className="text-sm text-muted-foreground">
                {content.format} · <Badge variant="outline">{content.status}</Badge>
              </p>
              <div className="mt-2 flex gap-2">
                <Link
                  className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-xs font-medium hover:bg-accent hover:text-accent-foreground"
                  href={`/contents/${contentId}/thumbnails`}
                >
                  Thumbnails
                </Link>
                <Link
                  className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-xs font-medium hover:bg-accent hover:text-accent-foreground"
                  href={`/contents/${contentId}/videos`}
                >
                  Vídeo
                </Link>
              </div>
            </>
          ) : null}
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
        >
          <div className="space-y-1">
            <p className="font-medium text-destructive">Não foi possível concluir</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Roteiro</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form className="space-y-3" onSubmit={createScript}>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-hook" hint="Primeiros segundos: a frase que prende a atenção.">Hook</FieldLabel>
              <Textarea id="new-hook" name="hook" rows={2} placeholder="Primeiros segundos" />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-body" hint="Desenvolvimento do roteiro, em linguagem natural.">Corpo</FieldLabel>
              <Textarea id="new-body" name="body" rows={5} placeholder="Desenvolvimento" />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-cta" hint="Chamada para ação no final (ex.: saiba mais, compre agora).">CTA</FieldLabel>
              <Textarea id="new-cta" name="cta" rows={2} placeholder="Chamada para ação" />
            </div>
            <Button type="submit">Nova versão</Button>
          </form>

          <div className="space-y-3">
            {scripts.map((script) => (
              <ScriptCard key={script.id} script={script} onChanged={load} />
            ))}
          </div>
        </CardContent>
      </Card>

      <AgentPanel contentId={contentId} />

      <Card>
        <CardHeader>
          <CardTitle>Storyboard</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form className="grid gap-3 md:grid-cols-2" onSubmit={createScene}>
            <div className="space-y-1 md:col-span-2">
              <FieldLabel htmlFor="scene-title" hint="Resumo curto do que acontece na cena.">Título da cena</FieldLabel>
              <Input id="scene-title" name="title" required placeholder="Cena 1" />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="scene-visual" hint="Plano, enquadramento ou referência visual.">Visual</FieldLabel>
              <Input id="scene-visual" name="visual" placeholder="Plano, referência" />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="scene-duration" hint="Duração estimada da cena, em segundos.">Duração (s)</FieldLabel>
              <Input id="scene-duration" name="durationSeconds" type="number" min={0} defaultValue={5} />
            </div>
            <div className="space-y-1 md:col-span-2">
              <FieldLabel htmlFor="scene-dialogue" hint="Fala, narração ou texto que aparece na tela.">Fala / texto</FieldLabel>
              <Textarea id="scene-dialogue" name="dialogue" rows={2} />
            </div>
            <Button className="md:col-span-2" type="submit">
              Adicionar cena
            </Button>
          </form>

          {scenes.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
              Nenhuma cena ainda. Descreva a primeira no formulário acima.
            </p>
          ) : null}

          <ol className="space-y-2">
            {scenes.map((scene, index) => (
              <li key={scene.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
                <div className="text-sm">
                  <span className="font-medium">
                    {scene.position}. {scene.title}
                  </span>
                  <span className="text-muted-foreground">
                    {' '}
                    · {scene.durationSeconds}s {scene.visual ? `· ${scene.visual}` : ''}
                  </span>
                  {scene.dialogue ? (
                    <p className="text-muted-foreground whitespace-pre-wrap">{scene.dialogue}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Mover cena ${scene.title} para cima`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Mover cena ${scene.title} para baixo`}
                    disabled={index === scenes.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={async () => {
                      if (!confirmDelete(`cena ${index + 1}`)) return
                      setError(null)
                      try {
                        await api.delete(`/api/scenes/${scene.id}`)
                        await load()
                      } catch (err) {
                        setError(errorMessage(err))
                      }
                    }}
                  >
                    Remover
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </main>
  )
}
