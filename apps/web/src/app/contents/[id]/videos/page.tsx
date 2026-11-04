'use client'

import Link from 'next/link'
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
import { api, errorMessage } from '@/lib/api'
import { PreviewPlayer } from '@/components/timeline/preview-player'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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

export default function VideoPage() {
  const params = useParams<{ id: string }>()
  const contentId = params.id
  const [project, setProject] = useState<VideoProject>(EMPTY)
  const [videos, setVideos] = useState<Asset[]>([])
  const [audios, setAudios] = useState<Asset[]>([])
  const [assetId, setAssetId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [format, setFormat] = useState<RenderFormat>('9:16')
  const [jobs, setJobs] = useState<RenderJob[]>([])

  const loadJobs = useCallback(async () => {
    setJobs(await api.get<RenderJob[]>(`/api/render-jobs?contentId=${contentId}`))
  }, [contentId])

  useEffect(() => {
    loadJobs().catch((err) => setError(errorMessage(err)))
  }, [loadJobs])

  useEffect(() => {
    if (!jobs.some((job) => job.status === 'queued' || job.status === 'running')) return
    const timer = setInterval(() => {
      loadJobs().catch(() => {})
    }, 2000)
    return () => clearInterval(timer)
  }, [jobs, loadJobs])

  const load = useCallback(async () => {
    const [p, v, a] = await Promise.all([
      api.get<VideoProject>(`/api/contents/${contentId}/video`),
      api.get<Asset[]>('/api/assets?kind=video'),
      api.get<Asset[]>('/api/assets?kind=audio')
    ])
    setProject({ ...EMPTY, ...p })
    setVideos(v)
    setAudios(a)
  }, [contentId])

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)))
  }, [load])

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

  const render = async () => {
    setError(null)
    setMessage(null)
    try {
      await api.post(`/api/contents/${contentId}/render`, { format })
      await loadJobs()
      setMessage('render iniciado/atualizado')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const save = async () => {
    setError(null)
    setMessage(null)
    try {
      const saved = await api.request<VideoProject>(`/api/contents/${contentId}/video`, {
        method: 'PUT',
        body: JSON.stringify({
          clips: project.clips,
          captions: project.captions,
          overlays: project.overlays,
          audioAssetId: project.audioAssetId,
          audioVolume: project.audioVolume,
          width: project.width,
          height: project.height
        })
      })
      setProject(saved)
      setMessage('timeline salva')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link className="text-sm text-muted-foreground underline-offset-4 hover:underline" href={`/contents/${contentId}`}>
            ← voltar ao conteúdo
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Vídeo</h1>
          <p className="text-sm text-muted-foreground">
            timeline MVP · {project.width}×{project.height} · {project.clips.length} clipes
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{project.captions.length} legendas</Badge>
          <Badge variant="outline">{project.overlays.length} overlays</Badge>
          <Button onClick={save}>Salvar timeline</Button>
        </div>
      </header>

      {error ? (
        <p className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive whitespace-pre-wrap">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-md border border-emerald-500/50 bg-emerald-500/10 p-3 text-sm text-emerald-500">
          {message}
        </p>
      ) : null}

      <Card>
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
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Clipes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-64 space-y-1">
              <Label>Vídeo da biblioteca</Label>
              <Select value={assetId} onValueChange={(value) => setAssetId(value ?? '')}>
                <SelectTrigger>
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

          {project.clips.map((clip, index) => (
            <div key={clip.id} className="grid gap-2 rounded-md border p-3 md:grid-cols-[1fr_repeat(3,110px)_auto]">
              <div className="self-center text-sm font-medium">
                {index + 1}. {clip.name}
              </div>
              <div className="space-y-1">
                <Label>Início (s)</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.1}
                  value={clip.trimStart}
                  onChange={(event) => updateClip(clip.id, { trimStart: Number(event.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <Label>Fim (s)</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.1}
                  value={clip.trimEnd}
                  onChange={(event) => updateClip(clip.id, { trimEnd: Number(event.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <Label>Volume</Label>
                <Input
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={clip.volume}
                  onChange={(event) => updateClip(clip.id, { volume: Number(event.target.value) })}
                />
              </div>
              <div className="flex items-center gap-1 self-end">
                <Button variant="outline" size="sm" disabled={index === 0} onClick={() => moveClip(index, -1)}>
                  ↑
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={index === project.clips.length - 1}
                  onClick={() => moveClip(index, 1)}
                >
                  ↓
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => set({ clips: project.clips.filter((item) => item.id !== clip.id) })}
                >
                  remover
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Legendas</CardTitle>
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
            <CardTitle>Overlays</CardTitle>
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
          <CardTitle>Exportar</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40 space-y-1">
              <Label>Formato</Label>
              <Select value={format} onValueChange={(value) => value && setFormat(value as RenderFormat)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="9:16">9:16 (vertical)</SelectItem>
                  <SelectItem value="16:9">16:9 (horizontal)</SelectItem>
                  <SelectItem value="1:1">1:1 (quadrado)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={render} disabled={project.clips.length === 0}>
              Renderizar
            </Button>
          </div>

          {jobs.length === 0 ? <p className="text-sm text-muted-foreground">nenhum render ainda</p> : null}
          {jobs.map((job) => (
            <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs">
              <span className="flex items-center gap-2">
                <Badge variant="outline">{job.format}</Badge>
                <span className={job.status === 'done' ? 'text-emerald-500' : job.status === 'error' ? 'text-destructive' : ''}>
                  {job.status}
                </span>
                {job.error ? <span className="text-destructive">{job.error.slice(0, 120)}</span> : null}
              </span>
              {job.status === 'done' ? (
                <span className="flex gap-3">
                  <a className="underline" href={`/api/render-jobs/${job.id}/file`} target="_blank" rel="noreferrer">
                    baixar mp4
                  </a>
                  <a className="underline" href={`/api/render-jobs/${job.id}/package`} target="_blank" rel="noreferrer">
                    pacote json
                  </a>
                </span>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Áudio</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="w-64 space-y-1">
            <Label>Faixa de áudio</Label>
            <Select
              value={project.audioAssetId ?? 'none'}
              onValueChange={(value) => set({ audioAssetId: value === 'none' ? null : value })}
            >
              <SelectTrigger>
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
            <Label>Volume</Label>
            <Input
              type="number"
              min={0}
              max={2}
              step={0.1}
              value={project.audioVolume}
              onChange={(event) => set({ audioVolume: Number(event.target.value) })}
            />
          </div>
        </CardContent>
      </Card>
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
        <Input name="text" placeholder="Texto da legenda" required />
        <Input name="start" type="number" min={0} step={0.1} placeholder="início" required />
        <Input name="end" type="number" min={0} step={0.1} placeholder="fim" required />
        <Button type="submit">Adicionar</Button>
      </form>
      {captions.map((caption) => (
        <div key={caption.id} className="flex items-center justify-between border-t pt-2 text-xs">
          <span>
            {caption.start}s–{caption.end}s · {caption.text}
          </span>
          <Button variant="ghost" size="sm" onClick={() => onRemove(caption.id)}>
            remover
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
        <Input name="text" placeholder="Texto do overlay" required />
        <Input name="start" type="number" min={0} step={0.1} placeholder="início" required />
        <Input name="end" type="number" min={0} step={0.1} placeholder="fim" required />
        <select name="position" className="rounded-md border bg-background px-2 text-sm">
          <option value="top">topo</option>
          <option value="center">centro</option>
          <option value="bottom">base</option>
        </select>
        <Button type="submit">Adicionar</Button>
      </form>
      {overlays.map((overlay) => (
        <div key={overlay.id} className="flex items-center justify-between border-t pt-2 text-xs">
          <span>
            {overlay.start}s–{overlay.end}s · {overlay.position} · {overlay.text}
          </span>
          <Button variant="ghost" size="sm" onClick={() => onRemove(overlay.id)}>
            remover
          </Button>
        </div>
      ))}
    </>
  )
}
