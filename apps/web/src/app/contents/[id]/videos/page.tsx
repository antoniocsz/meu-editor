'use client'

import { useParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_CAPTION_STYLE,
  EMPTY_NARRATION,
  NEW_OVERLAY_ANIMATION,
  lineEnd,
  type Narration,
  type OverlayAnimation
} from '@saas/contracts'
import type {
  Asset,
  BeatAnalysis,
  RenderFormat,
  RenderJob,
  VideoCaption,
  VideoClip,
  VideoOverlay,
  VideoProject
} from '@saas/contracts'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Captions,
  Check,
  Clock,
  Music,
  Sparkles,
  Film,
  Loader2,
  MicVocal,
  MousePointerClick,
  Save,
  Trash2
} from 'lucide-react'
import { EDITION_PAGE_CLASS, EditionHeader } from '@/components/edition-header'
import { AutoCaptions } from '@/components/timeline/auto-captions'
import { NarrationPanel } from '@/components/timeline/narration-panel'
import { CaptionStyleControl } from '@/components/timeline/caption-style'
import { useToast } from '@/components/toast'
import { FieldLabel } from '@/components/field-hint'
import { api, errorMessage } from '@/lib/api'
import { formatTime, PreviewPlayer, type PreviewControls } from '@/components/timeline/preview-player'
import { TimelineTracks, type TimelineSelection } from '@/components/timeline/timeline-tracks'
import { Segmented } from '@/components/segmented'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useSaveShortcut, useUnsavedChangesGuard } from '@/lib/use-unsaved-changes'
import { cn } from '@/lib/utils'
import { plural } from '@/lib/format'
import { nearestBeat, stepBeat } from '@/lib/beats'

const EMPTY: VideoProject = {
  contentId: '',
  clips: [],
  captions: [],
  overlays: [],
  captionStyle: DEFAULT_CAPTION_STYLE,
  audioAssetId: null,
  audioVolume: 1,
  narration: EMPTY_NARRATION,
  width: 1080,
  height: 1920,
  updatedAt: ''
}

const uid = () => Math.random().toString(36).slice(2, 10)

/** Duração padrão de uma legenda/destaque criado pelo "+": dá para ler sem pressa. */
const NEW_ITEM_SECONDS = 2.5

type TimelinePayload = Pick<
  VideoProject,
  | 'clips'
  | 'captions'
  | 'overlays'
  | 'captionStyle'
  | 'audioAssetId'
  | 'audioVolume'
  | 'narration'
  | 'width'
  | 'height'
>

const payloadOf = (project: VideoProject): TimelinePayload => ({
  clips: project.clips,
  captions: project.captions,
  overlays: project.overlays,
  captionStyle: project.captionStyle,
  audioAssetId: project.audioAssetId,
  audioVolume: project.audioVolume,
  narration: project.narration,
  width: project.width,
  height: project.height
})

const RENDER_FORMATS: { value: RenderFormat; label: string }[] = [
  { value: '9:16', label: '9:16 vertical' },
  { value: '16:9', label: '16:9 horizontal' },
  { value: '1:1', label: '1:1 quadrado' }
]

const JOB_STATUS: Record<RenderJob['status'], { label: string; tone: string }> = {
  queued: { label: 'Na fila', tone: 'bg-info-soft text-info-foreground' },
  running: { label: 'Renderizando', tone: 'bg-info-soft text-info-foreground' },
  done: { label: 'Concluído', tone: 'bg-success-soft text-success-foreground' },
  error: { label: 'Falhou', tone: 'bg-destructive-soft text-destructive' }
}

const POSITION_OPTIONS: { value: VideoOverlay['position']; label: string }[] = [
  { value: 'top', label: 'Topo' },
  { value: 'center', label: 'Meio' },
  { value: 'bottom', label: 'Base' }
]


const ANIMATION_OPTIONS: { value: OverlayAnimation; label: string }[] = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'fade', label: 'Surgir' },
  { value: 'rise', label: 'Subir' },
  { value: 'pop', label: 'Pop' }
]

const round1 = (value: number) => Math.round(value * 10) / 10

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
  const [time, setTime] = useState(0)
  const [selection, setSelection] = useState<TimelineSelection | null>(null)
  const [captionsOpen, setCaptionsOpen] = useState(false)
  const [narrationOpen, setNarrationOpen] = useState(false)
  const [beats, setBeats] = useState<BeatAnalysis | null>(null)
  const [beatsError, setBeatsError] = useState<string | null>(null)
  const playerRef = useRef<PreviewControls>(null)
  const { toast } = useToast()

  // Escolher um bloco ou "+ Clipe" troca o painel de legendas automáticas pelo inspetor.
  useEffect(() => {
    if (selection) setCaptionsOpen(false)
  }, [selection])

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

  // Batidas da trilha: analisadas uma vez por arquivo (a API guarda em cache).
  useEffect(() => {
    const audioId = project.audioAssetId
    setBeats(null)
    setBeatsError(null)
    if (!audioId) return
    let alive = true
    api
      .get<BeatAnalysis>(`/api/assets/${audioId}/beats`, { timeoutMs: 120_000 })
      .then((analysis) => {
        if (alive) setBeats(analysis)
      })
      .catch((err) => {
        if (alive) setBeatsError(errorMessage(err))
      })
    return () => {
      alive = false
    }
  }, [project.audioAssetId])

  const beatTimes = beats?.beats ?? []

  // [ e ] levam o player à batida anterior/seguinte.
  const beatNavRef = useRef({ beatTimes, time })
  useEffect(() => {
    beatNavRef.current = { beatTimes, time }
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '[' && event.key !== ']') return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return
      const { beatTimes: list, time: now } = beatNavRef.current
      const next = stepBeat(list, now, event.key === ']' ? 1 : -1)
      if (next === null) return
      event.preventDefault()
      playerRef.current?.seek(next)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const set = (patch: Partial<VideoProject>) => setProject((current) => ({ ...current, ...patch }))
  const updateNarration = (update: (current: Narration) => Narration) =>
    setProject((current) => ({ ...current, narration: update(current.narration) }))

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
    setSelection({ kind: 'clip', id: clip.id })
  }

  const addCaption = () => {
    const start = round1(time)
    const caption: VideoCaption = { id: uid(), text: 'Nova legenda', start, end: round1(start + NEW_ITEM_SECONDS) }
    set({ captions: [...project.captions, caption] })
    setSelection({ kind: 'caption', id: caption.id })
  }

  const addOverlay = () => {
    const start = round1(time)
    const overlay: VideoOverlay = {
      id: uid(),
      text: 'Novo destaque',
      start,
      end: round1(start + NEW_ITEM_SECONDS),
      position: 'center',
      animation: NEW_OVERLAY_ANIMATION
    }
    set({ overlays: [...project.overlays, overlay] })
    setSelection({ kind: 'overlay', id: overlay.id })
  }

  const updateClip = (id: string, patch: Partial<VideoClip>) =>
    set({ clips: project.clips.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip)) })
  const updateCaption = (id: string, patch: Partial<VideoCaption>) =>
    set({ captions: project.captions.map((item) => (item.id === id ? { ...item, ...patch } : item)) })
  const updateOverlay = (id: string, patch: Partial<VideoOverlay>) =>
    set({ overlays: project.overlays.map((item) => (item.id === id ? { ...item, ...patch } : item)) })

  /** Troca as legendas pelas geradas; "Desfazer" devolve as anteriores. */
  const applyGeneratedCaptions = (captions: VideoCaption[]) => {
    const previous = project.captions
    set({ captions })
    setCaptionsOpen(false)
    setMessage(null)
    toast({
      tone: 'success',
      message: `${plural(captions.length, 'legenda gerada', 'legendas geradas')}. Revise e salve.`,
      ...(previous.length > 0
        ? { action: { label: 'Desfazer', onClick: () => set({ captions: previous }) } }
        : {})
    })
  }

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
    if (saving || !dirty) return true
    setSaving(true)
    setError(null)
    try {
      const saved = await api.put<VideoProject>(`/api/contents/${contentId}/video`, payloadOf(project))
      const next = { ...EMPTY, ...saved }
      setProject(next)
      setSavedSnapshot(JSON.stringify(payloadOf(next)))
      setMessage('Timeline salva.')
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setSaving(false)
    }
  }

  useSaveShortcut(save)
  useUnsavedChangesGuard(dirty, 'Há alterações não salvas na timeline. Sair sem salvar?')

  const render = async () => {
    if (project.clips.length === 0) return
    if (dirty && !(await save())) return
    setError(null)
    setMessage(null)
    try {
      const job = await api.post<RenderJob>(`/api/contents/${contentId}/render`, { format })
      setJobs((current) => [job, ...current.filter((item) => item.id !== job.id)])
      setMessage('Render na fila. O andamento aparece em “Renders”, abaixo da linha do tempo.')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const audioName = audios.find((audio) => audio.id === project.audioAssetId)?.name ?? null

  return (
    <main className={EDITION_PAGE_CLASS}>
      <EditionHeader
        contentId={contentId}
        current="video"
        detail={`${project.width}×${project.height} · ${plural(project.clips.length, 'clipe', 'clipes')} · ${plural(project.captions.length, 'legenda', 'legendas')}`}
        actions={
          <>
            {dirty ? (
              <Badge className="border-primary/30 bg-warning-soft text-warning-foreground">
                Alterações não salvas
              </Badge>
            ) : savedSnapshot ? (
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                <Check className="size-4 text-success" aria-hidden="true" />
                Salvo
              </span>
            ) : null}
            <Button
              variant="outline"
              onClick={() => void save()}
              disabled={saving || !dirty}
              title="Salvar timeline (Ctrl+S)"
            >
              {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
              Salvar
            </Button>
            <div className="flex">
              <Button
                onClick={() => void render()}
                disabled={project.clips.length === 0 || saving || activeJob}
                className="rounded-r-none"
                title={project.clips.length === 0 ? 'Adicione ao menos um clipe para renderizar' : undefined}
              >
                {activeJob ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Film aria-hidden="true" />}
                {activeJob ? 'Renderizando…' : dirty ? 'Salvar e renderizar' : 'Renderizar MP4'}
              </Button>
              <Select
                value={format}
                onValueChange={(value) => value && setFormat(value as RenderFormat)}
                items={RENDER_FORMATS}
              >
                <SelectTrigger
                  aria-label={`Formato do render: ${format}`}
                  className="rounded-l-none border-l-0 border-primary/40 bg-primary/15 font-mono text-xs dark:bg-primary/15"
                >
                  <SelectValue>{() => format}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {RENDER_FORMATS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        }
      />

      {error ? (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive-soft p-3 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-destructive">Não foi possível concluir</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}
      {message ? (
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {message}
        </p>
      ) : (
        <p aria-live="polite" className="sr-only" />
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardContent>
            <PreviewPlayer
              clips={project.clips}
              captions={project.captions}
              overlays={project.overlays}
              captionStyle={project.captionStyle}
              audioAssetId={project.audioAssetId}
              audioVolume={project.audioVolume}
              narration={project.narration}
              width={project.width}
              height={project.height}
              maxHeight="max(16rem, 100vh - 38rem)"
              controls={playerRef}
              onTimeChange={setTime}
            />
          </CardContent>
        </Card>

        <Card className="@container">
          <CardContent>
            {narrationOpen ? (
              <NarrationPanel
                contentId={contentId}
                narration={project.narration}
                onChange={updateNarration}
                onPlayRange={(from, to) => playerRef.current?.playRange(from, to)}
                onApplyCaptions={applyGeneratedCaptions}
                onClose={() => setNarrationOpen(false)}
              />
            ) : captionsOpen ? (
              <AutoCaptions
                contentId={contentId}
                hasClips={project.clips.length > 0}
                existingCount={project.captions.length}
                dirty={dirty}
                captionStyle={project.captionStyle}
                onCaptionStyleChange={(captionStyle) => set({ captionStyle })}
                onSave={save}
                onApply={applyGeneratedCaptions}
                onClose={() => setCaptionsOpen(false)}
              />
            ) : (
              <Inspector
                project={project}
                selection={selection}
                time={time}
                videos={videos}
                audios={audios}
                assetId={assetId}
                onAssetChange={setAssetId}
                onAddClip={addClip}
                onUpdateClip={updateClip}
                onMoveClip={moveClip}
                onUpdateCaption={updateCaption}
                onUpdateOverlay={updateOverlay}
                beats={beatTimes}
                onPreview={(from, to) => playerRef.current?.playRange(from, to)}
                onSet={set}
                onUpdateNarration={updateNarration}
                onOpenNarration={() => {
                  setCaptionsOpen(false)
                  setNarrationOpen(true)
                }}
                onClear={() => setSelection(null)}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            Linha do tempo
            <span className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="outline" onClick={() => setSelection({ kind: 'new-clip' })}>
                + Clipe
              </Button>
              <Button size="sm" variant="outline" onClick={addCaption}>
                + Legenda
              </Button>
              <Button size="sm" variant="outline" onClick={addOverlay}>
                + Destaque
              </Button>
              <Button
                size="sm"
                variant="outline"
                aria-pressed={captionsOpen}
                onClick={() => {
                  setSelection(null)
                  setNarrationOpen(false)
                  setCaptionsOpen(true)
                }}
              >
                <Captions aria-hidden="true" />
                Gerar legendas
              </Button>
              <Button
                size="sm"
                variant="outline"
                aria-pressed={narrationOpen}
                onClick={() => {
                  setSelection(null)
                  setCaptionsOpen(false)
                  setNarrationOpen(true)
                }}
              >
                <MicVocal aria-hidden="true" />
                Falas
              </Button>
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <TimelineTracks
            clips={project.clips}
            captions={project.captions}
            overlays={project.overlays}
            lines={project.narration.lines}
            audioName={audioName}
            audioVolume={project.audioVolume}
            beats={beatTimes}
            bpm={beats?.bpm ?? null}
            time={time}
            selection={selection}
            onSelect={(next) => {
              setSelection(next)
              setCaptionsOpen(false)
              setNarrationOpen(false)
            }}
            onSeek={(next) => playerRef.current?.seek(next)}
          />
          <p className="mt-3 text-xs text-subtle-foreground">
            Clique num bloco para editar · clique na régua para levar o player ao tempo ·
            &nbsp;“+ Legenda” e “+ Destaque” começam no tempo atual ({formatTime(time)})
            {beatTimes.length > 0 ? (
              <>
                {' '}· <kbd className="font-mono">[</kbd> <kbd className="font-mono">]</kbd> vão à batida
                anterior/seguinte
              </>
            ) : null}
          </p>
          {project.audioAssetId && !beats && !beatsError ? (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-subtle-foreground" aria-live="polite">
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Procurando as batidas da trilha…
            </p>
          ) : null}
          {beatsError ? (
            <p className="mt-1 text-xs text-muted-foreground">Não deu para achar as batidas da trilha: {beatsError}</p>
          ) : null}
        </CardContent>
      </Card>

      {jobs.length > 0 ? (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Renders</CardTitle>
          </CardHeader>
          <CardContent>
            <ul aria-live="polite" className="divide-y text-sm">
              {jobs.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{job.format}</span>
                    <span
                      className={cn(
                        'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium',
                        JOB_STATUS[job.status].tone
                      )}
                    >
                      {JOB_STATUS[job.status].label}
                    </span>
                    {job.error ? (
                      <span className="max-w-md truncate text-xs text-destructive" title={job.error}>
                        {job.error}
                      </span>
                    ) : null}
                  </span>
                  {job.status === 'done' ? (
                    <span className="flex gap-3 text-xs">
                      <a
                        className="font-medium text-primary underline-offset-4 hover:underline"
                        href={`/api/render-jobs/${job.id}/file`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Baixar MP4
                      </a>
                      <a
                        className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        href={`/api/render-jobs/${job.id}/package`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Pacote JSON
                      </a>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </main>
  )
}

/** Painel à direita: edita o item selecionado na linha do tempo. */
function Inspector({
  project,
  selection,
  time,
  videos,
  audios,
  assetId,
  onAssetChange,
  onAddClip,
  onUpdateClip,
  onMoveClip,
  onUpdateCaption,
  onUpdateOverlay,
  beats,
  onPreview,
  onSet,
  onUpdateNarration,
  onOpenNarration,
  onClear
}: {
  project: VideoProject
  selection: TimelineSelection | null
  time: number
  videos: Asset[]
  audios: Asset[]
  assetId: string
  onAssetChange: (id: string) => void
  onAddClip: () => void
  onUpdateClip: (id: string, patch: Partial<VideoClip>) => void
  onMoveClip: (index: number, direction: -1 | 1) => void
  onUpdateCaption: (id: string, patch: Partial<VideoCaption>) => void
  onUpdateOverlay: (id: string, patch: Partial<VideoOverlay>) => void
  beats: number[]
  onPreview: (from: number, to: number) => void
  onSet: (patch: Partial<VideoProject>) => void
  onUpdateNarration: (update: (current: Narration) => Narration) => void
  onOpenNarration: () => void
  onClear: () => void
}) {
  if (selection?.kind === 'new-clip') {
    return (
      <InspectorSection title="Adicionar clipe">
        <div className="space-y-1">
          <FieldLabel htmlFor="clip-asset" hint="Só assets do tipo vídeo entram na timeline. Envie outros na Biblioteca.">Vídeo da biblioteca</FieldLabel>
          <Select
            value={assetId}
            onValueChange={(value) => onAssetChange(value ?? '')}
            items={videos.map((video) => ({ value: video.id, label: video.name }))}
          >
            <SelectTrigger id="clip-asset" className="w-full min-w-0">
              <SelectValue placeholder="Escolha um vídeo" className="block! min-w-0 truncate" />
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
        {videos.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhum vídeo na biblioteca. Envie um arquivo na Biblioteca para montar a timeline.
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button onClick={onAddClip} disabled={!assetId}>
            Adicionar ao fim
          </Button>
          <Button variant="ghost" onClick={onClear}>
            Cancelar
          </Button>
        </div>
      </InspectorSection>
    )
  }

  if (selection?.kind === 'clip') {
    const index = project.clips.findIndex((clip) => clip.id === selection.id)
    const clip = project.clips[index]
    if (clip) {
      const maxEnd = videos.find((video) => video.id === clip.assetId)?.durationSeconds ?? undefined
      // Onde o clipe começa e termina na timeline (clipes tocam em sequência).
      const clipStart = project.clips
        .slice(0, index)
        .reduce((sum, item) => sum + Math.max(0, item.trimEnd - item.trimStart), 0)
      const clipEnd = clipStart + Math.max(0, clip.trimEnd - clip.trimStart)
      const endBeat = nearestBeat(
        beats,
        clipEnd,
        (beat) =>
          beat > clipStart + 0.2 && (maxEnd === undefined || clip.trimStart + (beat - clipStart) <= maxEnd + 0.01)
      )
      return (
        <InspectorSection
          title="Clipe selecionado"
          counter={`${index + 1} de ${project.clips.length}`}
          subtitle={clip.name}
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <FieldLabel htmlFor="clip-start" hint="Segundo do vídeo original em que o trecho começa.">Corte início (s)</FieldLabel>
              <NumberInput
                id="clip-start"
                value={clip.trimStart}
                min={0}
                onCommit={(value) => onUpdateClip(clip.id, { trimStart: value })}
              />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="clip-end" hint="Segundo do vídeo original em que o trecho termina.">Corte fim (s)</FieldLabel>
              <NumberInput
                id="clip-end"
                value={clip.trimEnd}
                min={0}
                {...(maxEnd !== undefined ? { max: maxEnd } : {})}
                onCommit={(value) => onUpdateClip(clip.id, { trimEnd: value })}
              />
            </div>
          </div>
          <RangeWarning start={clip.trimStart} end={clip.trimEnd} />
          {endBeat !== null ? (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              disabled={Math.abs(endBeat - clipEnd) < 0.01}
              onClick={() =>
                onUpdateClip(clip.id, { trimEnd: Math.round((clip.trimStart + endBeat - clipStart) * 1000) / 1000 })
              }
            >
              <Music aria-hidden="true" />
              Terminar na batida ({formatTime(endBeat)})
            </Button>
          ) : null}
          <div className="space-y-1">
            <FieldLabel htmlFor="clip-volume" hint="0 = mudo, 1 = volume original, 2 = dobro.">Volume</FieldLabel>
            <NumberInput
              id="clip-volume"
              value={clip.volume ?? 1}
              min={0}
              max={2}
              onCommit={(value) => onUpdateClip(clip.id, { volume: value })}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={index === 0} onClick={() => onMoveClip(index, -1)}>
              <ArrowLeft aria-hidden="true" />
              Antes
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={index === project.clips.length - 1}
              onClick={() => onMoveClip(index, 1)}
            >
              Depois
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
          <RemoveButton
            label="Remover clipe"
            onClick={() => {
              onSet({ clips: project.clips.filter((item) => item.id !== clip.id) })
              onClear()
            }}
          />
        </InspectorSection>
      )
    }
  }

  if (selection?.kind === 'caption' || selection?.kind === 'overlay') {
    const isCaption = selection.kind === 'caption'
    const list: (VideoCaption | VideoOverlay)[] = isCaption ? project.captions : project.overlays
    const index = list.findIndex((item) => item.id === selection.id)
    const item = list[index]
    if (item) {
      const update = (patch: Partial<VideoOverlay>) =>
        isCaption ? onUpdateCaption(item.id, patch) : onUpdateOverlay(item.id, patch)
      const noun = isCaption ? 'legenda' : 'destaque'
      const startBeat = nearestBeat(beats, item.start)
      return (
        <InspectorSection
          title={isCaption ? 'Legenda selecionada' : 'Destaque selecionado'}
          counter={`${index + 1} de ${list.length}`}
        >
          <div className="space-y-1">
            <FieldLabel htmlFor="item-text">Texto</FieldLabel>
            <Textarea
              id="item-text"
              rows={3}
              value={item.text}
              onChange={(event) => update({ text: event.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <FieldLabel htmlFor="item-start">Início (s)</FieldLabel>
              <NumberInput id="item-start" value={item.start} min={0} onCommit={(value) => update({ start: value })} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="item-end">Fim (s)</FieldLabel>
              <NumberInput id="item-end" value={item.end} min={0} onCommit={(value) => update({ end: value })} />
            </div>
          </div>
          <RangeWarning start={item.start} end={item.end} />
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => {
              // Mantém a duração: só desloca o item para começar no tempo do player.
              const start = round1(time)
              update({ start, end: round1(start + Math.max(0.5, item.end - item.start)) })
            }}
          >
            <Clock aria-hidden="true" />
            Começar no tempo atual ({formatTime(time)})
          </Button>
          {startBeat !== null ? (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              disabled={Math.abs(startBeat - item.start) < 0.01}
              onClick={() => {
                const start = Math.round(startBeat * 1000) / 1000
                update({ start, end: Math.round((start + Math.max(0.5, item.end - item.start)) * 1000) / 1000 })
              }}
            >
              <Music aria-hidden="true" />
              Começar na batida ({formatTime(startBeat)})
            </Button>
          ) : null}
          {isCaption ? (
            <div className="border-t pt-3">
              <CaptionStyleControl
                value={project.captionStyle}
                onChange={(captionStyle) => onSet({ captionStyle })}
              />
            </div>
          ) : null}
          {!isCaption && 'position' in item ? (
            <div className="space-y-1.5">
              <FieldLabel>Posição</FieldLabel>
              <Segmented
                label="Posição do destaque"
                value={item.position}
                options={POSITION_OPTIONS}
                onChange={(value) => update({ position: value })}
              />
            </div>
          ) : null}
          {!isCaption && 'position' in item ? (
            <div className="space-y-1.5">
              <FieldLabel>Animação</FieldLabel>
              <Segmented
                label="Animação de entrada e saída do destaque"
                value={item.animation ?? 'none'}
                options={ANIMATION_OPTIONS}
                onChange={(value) => {
                  update({ animation: value })
                  // Mostra a animação escolhida na hora: entrada e um pouco do destaque parado.
                  if (value !== 'none') onPreview(Math.max(0, item.start - 0.2), Math.min(item.end, item.start + 1.2))
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={() => onPreview(Math.max(0, item.start - 0.2), item.end + 0.2)}
              >
                <Sparkles aria-hidden="true" />
                Ver o destaque inteiro
              </Button>
            </div>
          ) : null}
          <RemoveButton
            label={`Remover ${noun}`}
            onClick={() => {
              if (isCaption) onSet({ captions: project.captions.filter((entry) => entry.id !== item.id) })
              else onSet({ overlays: project.overlays.filter((entry) => entry.id !== item.id) })
              onClear()
            }}
          />
        </InspectorSection>
      )
    }
  }

  if (selection?.kind === 'line') {
    const lines = project.narration.lines
    const index = lines.findIndex((line) => line.id === selection.id)
    const line = lines[index]
    if (line) {
      const startBeat = nearestBeat(beats, line.start)
      const move = (start: number) =>
        onUpdateNarration((current) => ({
          ...current,
          lines: current.lines.map((item) => (item.id === line.id ? { ...item, start } : item))
        }))
      return (
        <InspectorSection title="Fala selecionada" counter={`${index + 1} de ${lines.length}`}>
          <p className="rounded-md bg-muted/50 p-2.5 text-sm">{line.text || 'Fala sem texto.'}</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <FieldLabel htmlFor="line-start">Início (s)</FieldLabel>
              <NumberInput id="line-start" value={line.start} min={0} onCommit={move} />
            </div>
            <div className="space-y-1">
              <FieldLabel>Duração</FieldLabel>
              <p className="flex h-9 items-center font-mono text-sm text-muted-foreground">
                {line.duration.toFixed(2).replace('.', ',')} s
              </p>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Button variant="outline" size="sm" onClick={() => move(round1(time))}>
              <Clock aria-hidden="true" />
              Começar no tempo atual ({formatTime(time)})
            </Button>
            {startBeat !== null ? (
              <Button variant="outline" size="sm" onClick={() => move(Number(startBeat.toFixed(3)))}>
                <Music aria-hidden="true" />
                Começar na batida ({startBeat.toFixed(2).replace('.', ',')} s)
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={() => onPreview(line.start, lineEnd(line))}>
              Ouvir a fala
            </Button>
            <Button variant="ghost" size="sm" onClick={onOpenNarration}>
              <MicVocal aria-hidden="true" />
              Editar texto ou refazer o áudio
            </Button>
          </div>
          <RemoveButton
            label="Tirar do vídeo"
            onClick={() => {
              onUpdateNarration((current) => ({
                ...current,
                lines: current.lines.filter((item) => item.id !== line.id)
              }))
              onClear()
            }}
          />
        </InspectorSection>
      )
    }
  }

  if (selection?.kind === 'audio') {
    return (
      <InspectorSection title="Trilha de áudio">
        <div className="space-y-1">
          <FieldLabel htmlFor="audio-asset" hint="Trilha separada dos clipes; o áudio dos clipes continua tocando.">Faixa</FieldLabel>
          <Select
            value={project.audioAssetId ?? 'none'}
            onValueChange={(value) => onSet({ audioAssetId: value === 'none' || !value ? null : value })}
            items={[
              { value: 'none', label: 'Sem trilha' },
              ...audios.map((audio) => ({ value: audio.id, label: audio.name }))
            ]}
          >
            <SelectTrigger id="audio-asset" className="w-full min-w-0">
              <SelectValue className="block! min-w-0 truncate" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sem trilha</SelectItem>
              {audios.map((audio) => (
                <SelectItem key={audio.id} value={audio.id}>
                  {audio.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <FieldLabel htmlFor="audio-volume" hint="0–2; vale só para a trilha, não para o áudio dos clipes.">Volume</FieldLabel>
          <NumberInput
            id="audio-volume"
            value={project.audioVolume}
            min={0}
            max={2}
            onCommit={(value) => onSet({ audioVolume: value })}
          />
        </div>
        {audios.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhum áudio na biblioteca. Envie um arquivo na Biblioteca para adicionar uma trilha.
          </p>
        ) : null}
      </InspectorSection>
    )
  }

  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-2 px-4 text-center">
      <MousePointerClick className="size-6 text-subtle-foreground" aria-hidden="true" />
      <p className="text-sm font-medium">Nada selecionado</p>
      <p className="text-sm text-muted-foreground">
        Clique num clipe, legenda, destaque, fala ou na trilha de áudio na linha do tempo para editar aqui.
      </p>
    </div>
  )
}

function InspectorSection({
  title,
  counter,
  subtitle,
  children
}: {
  title: string
  counter?: string
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <section aria-label={title} className="space-y-3">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          {counter ? <span className="font-mono text-xs text-subtle-foreground">{counter}</span> : null}
        </div>
        {subtitle ? <p className="truncate text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  )
}

function RangeWarning({ start, end }: { start: number; end: number }) {
  if (end > start) return null
  return (
    <p role="alert" className="text-xs text-destructive">
      O fim precisa ser depois do início.
    </p>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="border-t pt-3">
      <Button variant="destructive" size="sm" onClick={onClick}>
        <Trash2 aria-hidden="true" />
        {label}
      </Button>
    </div>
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
