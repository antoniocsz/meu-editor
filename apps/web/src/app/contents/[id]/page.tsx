'use client'

import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Copy, Loader2 } from 'lucide-react'
import type { Content, Script, ScriptStatus, Scene } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { plural } from '@/lib/format'
import { AgentPanel } from './agent-panel'
import { EDITION_PAGE_CLASS, EditionHeader } from '@/components/edition-header'
import { FieldLabel } from '@/components/field-hint'
import { useToast } from '@/components/toast'
import { useUndoableDelete } from '@/lib/use-undoable-delete'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
  onChanged,
  defaultEditing = false
}: {
  script: Script
  onChanged: () => Promise<void>
  defaultEditing?: boolean
}) {
  const [editing, setEditing] = useState(defaultEditing)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { toast } = useToast()

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setError(null)
    setSaving(true)
    try {
      await api.patch(`/api/scripts/${script.id}`, {
        hook: data.get('hook'),
        body: data.get('body'),
        cta: data.get('cta')
      })
      setEditing(false)
      await onChanged()
      toast({ tone: 'success', message: `Versão ${script.version} salva.` })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          Versão {script.version}
          <Badge variant="outline">{SCRIPT_LABEL[script.status]}</Badge>
        </CardTitle>
        <CardAction className="flex items-center gap-2">
          <Select
            value={script.status}
            onValueChange={async (value) => {
              try {
                await api.patch(`/api/scripts/${script.id}`, { status: value })
                await onChanged()
                toast({
                  tone: 'success',
                  message: `Versão ${script.version} marcada como ${SCRIPT_LABEL[value as ScriptStatus]}.`
                })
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
            {editing ? 'Fechar' : 'Editar'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              if (!confirmDelete(`roteiro v${script.version}`, ['todas as cenas deste roteiro'])) return
              try {
                await api.delete(`/api/scripts/${script.id}`)
                await onChanged()
                toast({ tone: 'success', message: `Versão ${script.version} removida.` })
              } catch (err) {
                setError(errorMessage(err))
              }
            }}
          >
            Remover
          </Button>
        </CardAction>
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
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {saving ? 'Salvando…' : 'Salvar'}
            </Button>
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
  const [creatingScript, setCreatingScript] = useState(false)
  // Versão recém-duplicada: abre já em edição.
  const [editingScriptId, setEditingScriptId] = useState<string | null>(null)
  const [creatingScene, setCreatingScene] = useState(false)
  const [moving, setMoving] = useState(false)
  const { toast } = useToast()
  const { remove: removeLater, isPending } = useUndoableDelete()
  const visibleScenes = scenes.filter((scene) => !isPending(scene.id))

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
    setCreatingScript(true)
    try {
      const created = await api.post<Script>(`/api/contents/${contentId}/scripts`, {
        hook: data.get('hook'),
        body: data.get('body'),
        cta: data.get('cta')
      })
      form.reset()
      await load()
      toast({ tone: 'success', message: `Versão ${created.version} criada.` })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setCreatingScript(false)
    }
  }

  /** "Nova versão" parte da atual: duplica hook, corpo e CTA e abre a cópia em edição. */
  const duplicateLatest = async () => {
    const latest = scripts[0]
    if (!latest) return
    setError(null)
    setCreatingScript(true)
    try {
      const created = await api.post<Script>(`/api/contents/${contentId}/scripts`, {
        hook: latest.hook,
        body: latest.body,
        cta: latest.cta
      })
      setEditingScriptId(created.id)
      await load()
      toast({ tone: 'success', message: `Versão ${created.version} criada a partir da ${latest.version}.` })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setCreatingScript(false)
    }
  }

  // A API já devolve da mais recente para a mais antiga.
  const [latestScript, ...olderScripts] = scripts

  const createScene = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setError(null)
    setCreatingScene(true)
    try {
      await api.post(`/api/contents/${contentId}/scenes`, {
        title: data.get('title'),
        visual: data.get('visual'),
        dialogue: data.get('dialogue'),
        durationSeconds: Number(data.get('durationSeconds') ?? 0)
      })
      form.reset()
      await load()
      toast({ tone: 'success', message: `Cena "${String(data.get('title') ?? '')}" adicionada.` })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setCreatingScene(false)
    }
  }

  const move = async (index: number, direction: -1 | 1) => {
    const next = [...visibleScenes]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    const current = next[index]
    const swap = next[target]
    if (!current || !swap) return
    next[index] = swap
    next[target] = current
    setError(null)
    setMoving(true)
    // Mostra a nova ordem já; a lista recarrega com a ordem salva.
    setScenes(next)
    try {
      await api.put(`/api/contents/${contentId}/scenes/order`, {
        ids: next.map((scene) => scene.id)
      })
      await load()
    } catch (err) {
      setError(errorMessage(err))
      await load().catch(() => undefined)
    } finally {
      setMoving(false)
    }
  }

  return (
    <main className={EDITION_PAGE_CLASS}>
      <EditionHeader
        contentId={contentId}
        current="roteiro"
        content={content}
        detail={`${plural(scripts.length, 'versão', 'versões')} · ${plural(visibleScenes.length, 'cena', 'cenas')}`}
      />

      {error ? (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive-soft p-3 text-sm"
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
          {latestScript ? (
            <CardAction>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void duplicateLatest()}
                disabled={creatingScript}
                title={`Cria a versão ${latestScript.version + 1} como cópia da ${latestScript.version}`}
              >
                {creatingScript ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
                {creatingScript ? 'Criando…' : 'Nova versão'}
              </Button>
            </CardAction>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {latestScript ? null : (
            <form className="space-y-3" onSubmit={createScript}>
              <p className="text-sm text-muted-foreground">
                Escreva a primeira versão do roteiro. Depois, “Nova versão” parte sempre da mais recente.
              </p>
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
              <Button type="submit" disabled={creatingScript}>
                {creatingScript ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                {creatingScript ? 'Criando…' : 'Criar versão 1'}
              </Button>
            </form>
          )}

          {latestScript ? (
            <ScriptCard
              key={latestScript.id}
              script={latestScript}
              onChanged={load}
              defaultEditing={latestScript.id === editingScriptId}
            />
          ) : null}

          {olderScripts.length > 0 ? (
            <details className="group">
              <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-8 [&::-webkit-details-marker]:hidden">
                Versões anteriores ({olderScripts.length})
                <ChevronDown
                  className="size-3.5 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="mt-2 space-y-3">
                {olderScripts.map((script) => (
                  <ScriptCard key={script.id} script={script} onChanged={load} />
                ))}
              </div>
            </details>
          ) : null}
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
            <Button className="md:col-span-2" type="submit" disabled={creatingScene}>
              {creatingScene ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {creatingScene ? 'Adicionando…' : 'Adicionar cena'}
            </Button>
          </form>

          {visibleScenes.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
              Nenhuma cena ainda. Descreva a primeira no formulário acima.
            </p>
          ) : null}

          <ol className="space-y-2">
            {visibleScenes.map((scene, index) => (
              <li key={scene.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
                <div className="text-sm">
                  <span className="font-medium">
                    {index + 1}. {scene.title}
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
                    disabled={index === 0 || moving}
                    onClick={() => void move(index, -1)}
                  >
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Mover cena ${scene.title} para baixo`}
                    disabled={index === visibleScenes.length - 1 || moving}
                    onClick={() => void move(index, 1)}
                  >
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Remover cena ${scene.title}`}
                    onClick={() => {
                      // Sem confirmação: a cena some e o aviso oferece "Desfazer".
                      setError(null)
                      removeLater({
                        id: scene.id,
                        url: `/api/scenes/${scene.id}`,
                        message: `Cena "${scene.title}" removida.`,
                        onCommitted: load
                      })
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
