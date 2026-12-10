'use client'

import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import type {
  Asset,
  RenderFormat,
  RenderJob,
  VideoCaption,
  VideoClip,
  VideoOverlay,
  VideoProject
} from '@saas/contracts'
import { AlertTriangle, ArrowDown, ArrowUp, Loader2, Save, Trash2 } from 'lucide-react'
import { EDITION_PAGE_CLASS, EditionHeader } from '@/components/edition-header'
import { FieldHint, FieldLabel } from '@/components/field-hint'
import { api, errorMessage } from '@/lib/api'
import { PreviewPlayer } from '@/components/timeline/preview-player'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const EMPTY: VideoProject = {
  contentId: '',
  clips: [],
  captions: [],
  overlays: [],
  audioAssetId: null,
  audioVolume: 1,
  width: 1080,
  height: 1920,
  updatedAt: ''
}

const uid = () => Math.random().toString(36).slice(2, 10)

type TimelinePayload = Pick<
  VideoProject,
  'clips' | 'captions' | 'overlays' | 'audioAssetId' | 'audioVolume' | 'width' | 'height'
>

const payloadOf = (project: VideoProject): TimelinePayload => ({
  clips: project.clips,
  captions: project.captions,
  overlays: project.overlays,
  audioAssetId: project.audioAssetId,
  audioVolume: project.audioVolume,
  width: project.width,
  height: project.height
})

const STATUS_LABEL: Record<RenderJob['status'], string> = {
  queued: 'na fila',
  running: 'renderizando',
  done: 'concluído',
  error: 'falhou'
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

export default function VideoPage() {
  const params = useParams<{ id: string }>()
  const contentId = params.id
  const [project, setProject] = useState<VideoProject>(EMPTY)
  const [savedSnapshot, setSavedSnapshot] = useState('')
  const [videos, setVideos] = useState<Asset[]>([])
  const [audios, setAudios] = useState<Asset[]>([])
  const [assetId, setAssetId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [format, setFormat] = useState<RenderFormat>('9:16')
  const [jobs, setJobs] = useState<RenderJob[]>([])
  const [saving, setSaving] = useState(false)

  const dirty = savedSnapshot !== '' && JSON.stringify(payloadOf(project)) !== savedSnapshot
  const activeJob = jobs.some((job) => job.status === 'queued' || job.status === 'running')

  const loadJobs = useCallback(async () => {
    setJobs(await api.get<RenderJob[]>(`/api/render-jobs?contentId=${contentId}`))
  }, [contentId])

  useEffect(() => {
    loadJobs().catch((err) => setError(errorMessage(err)))
  }, [loadJobs])

  useEffect(() => {
    if (!activeJob) return
    const timer = setTimeout(() => {
      loadJobs().catch((err) => setError(errorMessage(err)))
    }, 1500)
    return () => clearTimeout(timer)
  }, [activeJob, jobs, loadJobs])

  const load = useCallback(async () => {
    const [p, v, a] = await Promise.all([
      api.get<VideoProject>(`/api/contents/${contentId}/video`),
      api.get<Asset[]>('/api/assets?kind=video'),
      api.get<Asset[]>('/api/assets?kind=audio')
    ])
    const next = { ...EMPTY, ...p }
    setProject(next)
    setSavedSnapshot(JSON.stringify(payloadOf(next)))
    setVideos(v)
    setAudios(a)
  }, [contentId])

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)))
  }, [load])

  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const set = (patch: Partial<VideoProject>) => setProject((current) => ({ ...current, ...patch }))

  const addClip = () => {
    const asset = videos.find((item) => item.id === assetId)
    if (!asset) return
    const clip: VideoClip = {
      id: uid(),
      assetId: asset.id,
      name: asset.name,
      trimStart: 0,
      trimEnd: asset.durationSeconds ?? 10,
      volume: 1
    }
    set({ clips: [...project.clips, clip] })
    setAssetId('')
  }

  const updateClip = (id: string, patch: Partial<VideoClip>) =>
    set({ clips: project.clips.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip)) })

  const moveClip = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= project.clips.length) return
    const next = [...project.clips]
    const current = next[index]!
    next[index] = next[target]!
    next[target] = current
    set({ clips: next })
  }

  const save = async (): Promise<boolean> => {
    setSaving(true)
    setError(null)
    try {
      const saved = await api.put<VideoProject>(`/api/contents/${contentId}/video`, payloadOf(project))
      const next = { ...EMPTY, ...saved }
      setProject(next)
      setSavedSnapshot(JSON.stringify(payloadOf(next)))
      setMessage('Timeline salva. Você já pode renderizar.')
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setSaving(false)
    }
  }

  const render = async () => {
    if (project.clips.length === 0) return
    if (dirty && !(await save())) return
    setError(null)
    setMessage(null)
    try {
      const job = await api.post<RenderJob>(`/api/contents/${contentId}/render`, { format })
      setJobs((current) => [job, ...current.filter((item) => item.id !== job.id)])
      setMessage('Render na fila. O progresso aparece em Exportar.')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <main className={EDITION_PAGE_CLASS}>
      <EditionHeader
        contentId={contentId}
        current="video"
        detail={`${project.width}×${project.height} · ${plural(project.clips.length, 'clipe', 'clipes')} · ${plural(project.captions.length, 'legenda', 'legendas')}`}
        actions={
          <>
            {dirty ? (
              <Badge className="border-primary/30 bg-primary/10 text-primary">alterações não salvas</Badge>
            ) : null}
            <Button onClick={() => void save()} disabled={saving || !dirty} variant="outline">
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}
              {dirty ? 'Salvar timeline' : 'Timeline salva'}
            </Button>
          </>
        }
      />

      {error ? (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-destructive">Não foi possível concluir</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}
      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {message}
      </p>

      {/* Preview fixo ao lado em telas largas: editar a timeline sem perder o vídeo de vista. */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="xl:sticky xl:top-4">
          <CardHeader>
            <CardTitle>Preview</CardTitle>
          </CardHeader>
          <CardContent>
            <PreviewPlayer
              clips={project.clips}
              captions={project.captions}
              overlays={project.overlays}
              audioAssetId={project.audioAssetId}
              audioVolume={project.audioVolume}
              width={project.width}
              height={project.height}
            />
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                Clipes
                <Badge variant="secondary">{project.clips.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-64 space-y-1">
                  <FieldLabel htmlFor="clip-asset" hint="Só assets do tipo vídeo entram na timeline. Envie outros na Biblioteca.">Vídeo da biblioteca</FieldLabel>
                  <Select
                    value={assetId}
                    onValueChange={(value) => setAssetId(value ?? '')}
                    items={videos.map((video) => ({ value: video.id, label: video.name }))}
                  >
                    <SelectTrigger id="clip-asset">
                      <SelectValue placeholder="escolha um vídeo" />
                    </SelectTrigger>
                    <SelectContent>
                      {videos.map((video) => (
                        <SelectItem key={video.id} value={video.id}>
                          {video.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={addClip} disabled={!assetId}>
                  Adicionar clipe
                </Button>
              </div>

              {project.clips.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
                  Nenhum clipe ainda. Escolha um vídeo da biblioteca e clique em “Adicionar clipe”.
                </p>
              ) : null}

              {project.clips.map((clip, index) => (
                <div
                  key={clip.id}
                  className="grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_repeat(3,110px)_auto]"
                >
                  <div className="self-center text-sm font-medium">
                    {index + 1}. {clip.name}
                  </div>
                  <div className="space-y-1">
                    <FieldLabel htmlFor={`clip-${clip.id}-start`} hint="Segundo inicial do trecho usado deste clipe.">Início (s)</FieldLabel>
                    <NumberInput
                      id={`clip-${clip.id}-start`}
                      value={clip.trimStart}
                      min={0}
                      onCommit={(value) => updateClip(clip.id, { trimStart: value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel htmlFor={`clip-${clip.id}-end`} hint="Segundo final; precisa ser maior que o início e caber no vídeo.">Fim (s)</FieldLabel>
                    <NumberInput
                      id={`clip-${clip.id}-end`}
                      value={clip.trimEnd}
                      min={0}
                      onCommit={(value) => updateClip(clip.id, { trimEnd: value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel htmlFor={`clip-${clip.id}-volume`} hint="0 = mudo, 1 = volume original, 2 = dobro.">Volume</FieldLabel>
                    <NumberInput
                      id={`clip-${clip.id}-volume`}
                      value={clip.volume ?? 1}
                      min={0}
                      max={2}
                      onCommit={(value) => updateClip(clip.id, { volume: value })}
                    />
                  </div>
                  <div className="flex items-center gap-1 self-end">
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Mover ${clip.name} para cima`}
                      disabled={index === 0}
                      onClick={() => moveClip(index, -1)}
                    >
                      <ArrowUp className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Mover ${clip.name} para baixo`}
                      disabled={index === project.clips.length - 1}
                      onClick={() => moveClip(index, 1)}
                    >
                      <ArrowDown className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover clipe ${clip.name}`}
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => set({ clips: project.clips.filter((item) => item.id !== clip.id) })}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="grid gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  Legendas
                  <FieldHint text="Texto e tempos (início/fim) em segundos da timeline. Todos aparecem no preview e no render." />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <CaptionForm
                  onAdd={(caption) => set({ captions: [...project.captions, caption] })}
                  captions={project.captions}
                  onRemove={(id) => set({ captions: project.captions.filter((caption) => caption.id !== id) })}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  Overlays
                  <FieldHint text="Texto de destaque posicionado no topo, centro ou base, entre os tempos informados." />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <OverlayForm
                  onAdd={(overlay) => set({ overlays: [...project.overlays, overlay] })}
                  overlays={project.overlays}
                  onRemove={(id) => set({ overlays: project.overlays.filter((overlay) => overlay.id !== id) })}
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Áudio</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-3">
              <div className="w-64 space-y-1">
                <FieldLabel htmlFor="audio-asset" hint="Trilha separada dos clipes; o áudio dos clipes continua tocando.">Faixa de áudio</FieldLabel>
                <Select
                  value={project.audioAssetId ?? 'none'}
                  onValueChange={(value) => set({ audioAssetId: value === 'none' ? null : value })}
                  items={[
                    { value: 'none', label: 'sem áudio' },
                    ...audios.map((audio) => ({ value: audio.id, label: audio.name }))
                  ]}
                >
                  <SelectTrigger id="audio-asset">
                    <SelectValue placeholder="sem áudio" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">sem áudio</SelectItem>
                    {audios.map((audio) => (
                      <SelectItem key={audio.id} value={audio.id}>
                        {audio.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-32 space-y-1">
                <FieldLabel htmlFor="audio-volume" hint="0–2; aplica-se só à trilha externa.">Volume</FieldLabel>
                <NumberInput
                  id="audio-volume"
                  value={project.audioVolume}
                  min={0}
                  max={2}
                  onCommit={(value) => set({ audioVolume: value })}
                />
              </div>
              {audios.length === 0 ? (
                <p className="w-full text-xs text-muted-foreground">
                  Nenhum áudio na biblioteca. Envie um arquivo na Biblioteca para adicionar uma faixa.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Exportar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-40 space-y-1">
                  <FieldLabel htmlFor="render-format" hint="9:16 vertical, 16:9 horizontal, 1:1 quadrado.">Formato</FieldLabel>
                  <Select
                    value={format}
                    onValueChange={(value) => value && setFormat(value as RenderFormat)}
                    items={[
                      { value: '9:16', label: '9:16 (vertical)' },
                      { value: '16:9', label: '16:9 (horizontal)' },
                      { value: '1:1', label: '1:1 (quadrado)' }
                    ]}
                  >
                    <SelectTrigger id="render-format">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="9:16">9:16 (vertical)</SelectItem>
                      <SelectItem value="16:9">16:9 (horizontal)</SelectItem>
                      <SelectItem value="1:1">1:1 (quadrado)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  onClick={() => void render()}
                  disabled={project.clips.length === 0 || saving || activeJob}
                >
                  {activeJob ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                  {activeJob ? 'Renderizando…' : dirty ? 'Salvar e renderizar' : 'Renderizar'}
                </Button>
              </div>
              {dirty ? (
                <p className="text-xs text-muted-foreground">
                  Há alterações não salvas — renderizar salva a timeline antes de enviar.
                </p>
              ) : null}

              <div aria-live="polite" className="space-y-2">
                {jobs.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
                    Nenhum render ainda. Monte a timeline e clique em “Renderizar”.
                  </p>
                ) : null}
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{job.format}</Badge>
                      <span
                        className={
                          job.status === 'done'
                            ? 'text-emerald-400'
                            : job.status === 'error'
                              ? 'text-destructive'
                              : 'text-primary'
                        }
                      >
                        {STATUS_LABEL[job.status]}
                      </span>
                      {job.error ? (
                        <span className="max-w-md truncate text-destructive" title={job.error}>
                          {job.error}
                        </span>
                      ) : null}
                    </span>
                    {job.status === 'done' ? (
                      <span className="flex gap-3">
                        <a
                          className="underline underline-offset-4 hover:text-foreground"
                          href={`/api/render-jobs/${job.id}/file`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          baixar mp4
                        </a>
                        <a
                          className="underline underline-offset-4 hover:text-foreground"
                          href={`/api/render-jobs/${job.id}/package`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          pacote json
                        </a>
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  )
}

function CaptionForm({
  captions,
  onAdd,
  onRemove
}: {
  captions: VideoCaption[]
  onAdd: (caption: VideoCaption) => void
  onRemove: (id: string) => void
}) {
  return (
    <>
      <form
        className="grid gap-2 md:grid-cols-[1fr_80px_80px_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          onAdd({
            id: uid(),
            text: String(data.get('text') ?? ''),
            start: Number(data.get('start') ?? 0),
            end: Number(data.get('end') ?? 0)
          })
          event.currentTarget.reset()
        }}
      >
        <Input name="text" aria-label="Texto da legenda" placeholder="Texto da legenda" required />
        <Input name="start" aria-label="Início da legenda (s)" type="number" min={0} step={0.1} placeholder="início" required />
        <Input name="end" aria-label="Fim da legenda (s)" type="number" min={0} step={0.1} placeholder="fim" required />
        <Button type="submit">Adicionar</Button>
      </form>
      {captions.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nenhuma legenda ainda. Preencha texto, início e fim para adicionar.
        </p>
      ) : null}
      {captions.map((caption) => (
        <div key={caption.id} className="flex items-center justify-between border-t pt-2 text-xs">
          <span>
            {caption.start}s–{caption.end}s · {caption.text}
          </span>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Remover legenda "${caption.text}"`}
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onRemove(caption.id)}
          >
            Remover
          </Button>
        </div>
      ))}
    </>
  )
}

function OverlayForm({
  overlays,
  onAdd,
  onRemove
}: {
  overlays: VideoOverlay[]
  onAdd: (overlay: VideoOverlay) => void
  onRemove: (id: string) => void
}) {
  return (
    <>
      <form
        className="grid gap-2 md:grid-cols-[1fr_80px_80px_110px_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          onAdd({
            id: uid(),
            text: String(data.get('text') ?? ''),
            start: Number(data.get('start') ?? 0),
            end: Number(data.get('end') ?? 0),
            position: String(data.get('position') ?? 'bottom') as VideoOverlay['position']
          })
          event.currentTarget.reset()
        }}
      >
        <Input name="text" aria-label="Texto do overlay" placeholder="Texto do overlay" required />
        <Input name="start" aria-label="Início do overlay (s)" type="number" min={0} step={0.1} placeholder="início" required />
        <Input name="end" aria-label="Fim do overlay (s)" type="number" min={0} step={0.1} placeholder="fim" required />
        <select
          name="position"
          aria-label="Posição do overlay"
          className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
        >
          <option value="top">topo</option>
          <option value="center">centro</option>
          <option value="bottom">base</option>
        </select>
        <Button type="submit">Adicionar</Button>
      </form>
      {overlays.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nenhum overlay ainda. Use para destacar chamadas durante o vídeo.
        </p>
      ) : null}
      {overlays.map((overlay) => (
        <div key={overlay.id} className="flex items-center justify-between border-t pt-2 text-xs">
          <span>
            {overlay.start}s–{overlay.end}s · {overlay.position} · {overlay.text}
          </span>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Remover overlay "${overlay.text}"`}
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onRemove(overlay.id)}
          >
            Remover
          </Button>
        </div>
      ))}
    </>
  )
}

function NumberInput({
  id,
  value,
  min = 0,
  max,
  onCommit
}: {
  id: string
  value: number
  min?: number
  max?: number
  onCommit: (value: number) => void
}) {
  const [text, setText] = useState(String(value))

  useEffect(() => {
    setText(String(value))
  }, [value])

  const commit = () => {
    const parsed = Number(text.replace(',', '.'))
    if (!Number.isFinite(parsed)) {
      setText(String(value))
      return
    }
    const clamped = Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min, parsed))
    setText(String(clamped))
    if (clamped !== value) onCommit(clamped)
  }

  return (
    <Input
      id={id}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={0.1}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
    />
  )
}
