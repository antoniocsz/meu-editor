'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Loader2, Play, Square, Trash2, Upload, Wand2 } from 'lucide-react'
import {
  MOUTH_LABELS,
  MOUTH_SHAPES,
  REQUIRED_MOUTHS,
  mouthAsset,
  shapeAt,
  type Asset,
  type Avatar,
  type AvatarPatch,
  type LipSyncEngineStatus,
  type LipSyncResult,
  type MouthShape
} from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DEFAULT_PUPPET, puppetSvg, svgToPng, type PuppetColors } from './puppet'

const fileUrl = (assetId: string) => `/api/assets/${assetId}/file`
const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
const megabytes = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`

/** Prévia do bonequinho: a boca passa pelos formatos para mostrar como ele fala. */
const PREVIEW_LOOP: MouthShape[] = ['X', 'B', 'C', 'D', 'C', 'E', 'F', 'B', 'A', 'G', 'C', 'H', 'X']

function RhubarbEngine() {
  const [status, setStatus] = useState<LipSyncEngineStatus | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.get<LipSyncEngineStatus>('/api/lipsync/engine').then(setStatus).catch(() => setStatus(null))
  }, [])

  useEffect(() => {
    if (status?.state !== 'downloading') return
    const timer = setTimeout(() => {
      api.get<LipSyncEngineStatus>('/api/lipsync/engine').then(setStatus).catch(() => undefined)
    }, 1000)
    return () => clearTimeout(timer)
  }, [status])

  const install = async () => {
    setError(null)
    try {
      setStatus(await api.post<LipSyncEngineStatus>('/api/lipsync/engine', {}))
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  if (!status || status.state === 'unsupported') return null
  return (
    <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3 text-sm">
      {status.state === 'ready' ? (
        <p>
          <span className="font-medium">Boca precisa ligada.</span>{' '}
          <span className="text-muted-foreground">O Rhubarb lê os sons da fala para escolher cada boca.</span>
        </p>
      ) : status.state === 'downloading' ? (
        <div className="space-y-1" aria-live="polite">
          <p className="font-medium">Baixando o Rhubarb… {Math.round((status.progress ?? 0) * 100)}%</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round((status.progress ?? 0) * 100)}%` }} />
          </div>
        </div>
      ) : (
        <>
          <p>
            <span className="font-medium">Sem o Rhubarb, a boca segue o volume da voz.</span>{' '}
            <span className="text-muted-foreground">
              Ele lê os sons da fala (P, A, O, F…) e deixa a boca bem mais fiel. Baixa uma vez ({megabytes(status.downloadBytes)}),
              roda no computador.
            </span>
          </p>
          {status.state === 'error' ? <p className="text-destructive">O download falhou: {status.message}</p> : null}
          <Button size="sm" variant="outline" onClick={() => void install()}>
            <Download aria-hidden="true" />
            {status.state === 'error' ? 'Tentar de novo' : 'Baixar o Rhubarb'}
          </Button>
        </>
      )}
      {error ? <p className="text-destructive">{error}</p> : null}
    </div>
  )
}

/**
 * Bocas do avatar: o bonequinho pronto (cores à escolha) ou uma imagem por formato de boca,
 * enviada pelo criador. Com as bocas, o avatar aparece falando nos vídeos.
 */
export function MouthsCard({
  avatar,
  onChange,
  onError
}: {
  avatar: Avatar
  onChange: (avatar: Avatar) => void
  onError: (message: string | null) => void
}) {
  const [colors, setColors] = useState<PuppetColors>(DEFAULT_PUPPET)
  const [frame, setFrame] = useState(0)
  const [creating, setCreating] = useState(false)
  const [uploading, setUploading] = useState<MouthShape | null>(null)
  const [testing, setTesting] = useState<{ shape: MouthShape; source: LipSyncResult['source'] } | null>(null)
  const [loadingTest, setLoadingTest] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const frameRef = useRef(0)

  const ready = REQUIRED_MOUTHS.every((shape) => avatar.mouths[shape])
  const missing = REQUIRED_MOUTHS.filter((shape) => !avatar.mouths[shape])

  useEffect(() => {
    const timer = setInterval(() => setFrame((value) => (value + 1) % PREVIEW_LOOP.length), 140)
    return () => clearInterval(timer)
  }, [])
  const previewSvg = useMemo(() => svgUrl(puppetSvg(colors, PREVIEW_LOOP[frame] ?? 'X')), [colors, frame])

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current)
      audioRef.current?.pause()
    },
    []
  )

  const patch = async (body: AvatarPatch) => {
    onChange(await api.patch<Avatar>(`/api/avatars/${avatar.id}`, body))
  }

  const uploadPng = async (blob: Blob, name: string) => {
    const data = new FormData()
    data.set('file', new File([blob], name, { type: blob.type || 'image/png' }))
    data.set('tags', 'avatar,boca')
    return api.upload<Asset>('/api/assets', data)
  }

  const createPuppet = async () => {
    setCreating(true)
    onError(null)
    try {
      const mouths: Partial<Record<MouthShape, string>> = {}
      for (const shape of MOUTH_SHAPES) {
        const png = await svgToPng(puppetSvg(colors, shape))
        mouths[shape] = (await uploadPng(png, `${avatar.name} - boca ${shape}.png`)).id
      }
      await patch({ mouths, imageAssetId: mouths.X ?? null })
    } catch (err) {
      onError(errorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  const uploadShape = async (shape: MouthShape, file: File) => {
    setUploading(shape)
    onError(null)
    try {
      const asset = await uploadPng(file, file.name)
      if (!asset.mime.startsWith('image/')) {
        onError('Este arquivo não é uma imagem.')
        return
      }
      await patch({ mouths: { [shape]: asset.id } })
    } catch (err) {
      onError(errorMessage(err))
    } finally {
      setUploading(null)
    }
  }

  const stopTest = () => {
    cancelAnimationFrame(frameRef.current)
    audioRef.current?.pause()
    setTesting(null)
  }

  /** Toca a primeira gravação da voz com a boca acompanhando, como no vídeo. */
  const test = async () => {
    const sample = avatar.voiceSamples[0]
    if (!sample) return
    setLoadingTest(true)
    onError(null)
    try {
      const result = await api.get<LipSyncResult>(`/api/assets/${sample.assetId}/mouth-cues`, { timeoutMs: 300_000 })
      const audio = new Audio(fileUrl(sample.assetId))
      audioRef.current?.pause()
      audioRef.current = audio
      setTesting({ shape: 'X', source: result.source })
      const tick = () => {
        setTesting({ shape: shapeAt(result.cues, audio.currentTime), source: result.source })
        if (!audio.paused && !audio.ended) frameRef.current = requestAnimationFrame(tick)
        else setTesting(null)
      }
      await audio.play()
      frameRef.current = requestAnimationFrame(tick)
    } catch (err) {
      onError(errorMessage(err))
      setTesting(null)
    } finally {
      setLoadingTest(false)
    }
  }

  const testImage = testing ? mouthAsset(avatar.mouths, testing.shape) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bocas para falar no vídeo</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">
          {ready
            ? 'Pronto: nas edições, ligue "Mostrar o avatar" em Falas e ele aparece falando no vídeo.'
            : `O avatar fala trocando a imagem da boca. Use o bonequinho pronto ou envie uma imagem por formato (faltam: ${missing.join(', ')}).`}
        </p>

        <div className="grid gap-5 md:grid-cols-[12rem_minmax(0,1fr)]">
          <div className="space-y-2">
            <img src={previewSvg} alt="Prévia do bonequinho falando" className="aspect-[4/5] w-full rounded-lg border bg-muted/40" />
          </div>
          <div className="space-y-3">
            <p className="text-sm font-medium">Bonequinho pronto</p>
            <div className="flex flex-wrap gap-4">
              {(
                [
                  ['skin', 'Pele'],
                  ['hair', 'Cabelo'],
                  ['shirt', 'Camisa']
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <input
                    type="color"
                    value={colors[key]}
                    onChange={(event) => setColors((current) => ({ ...current, [key]: event.target.value }))}
                    className="size-9 cursor-pointer rounded-md border bg-transparent p-0.5"
                  />
                  {label}
                </label>
              ))}
            </div>
            <Button onClick={() => void createPuppet()} disabled={creating}>
              {creating ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Wand2 aria-hidden="true" />}
              {creating ? 'Criando as bocas…' : ready ? 'Trocar pelo bonequinho' : 'Usar este bonequinho'}
            </Button>
            <p className="text-xs text-muted-foreground">
              Cria as 9 bocas com fundo transparente e usa o rosto em repouso como imagem do avatar.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Uma imagem por boca</p>
          <p className="text-xs text-muted-foreground">
            Mesmo tamanho e enquadramento em todas, com fundo transparente. Faltando G, H ou X, o editor usa a boca mais
            parecida.
          </p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
            {MOUTH_SHAPES.map((shape) => {
              const id = avatar.mouths[shape]
              const inputId = `mouth-${shape}`
              return (
                <li key={shape} className="space-y-1">
                  <div
                    className={cn(
                      'relative grid aspect-[4/5] place-items-center overflow-hidden rounded-md border bg-muted/40',
                      !id && 'border-dashed',
                      testing?.shape === shape && 'ring-2 ring-primary'
                    )}
                  >
                    {id ? (
                      <img src={fileUrl(id)} alt={`Boca ${shape}`} className="size-full object-contain" loading="lazy" />
                    ) : (
                      <span className="font-mono text-lg text-subtle-foreground">{shape}</span>
                    )}
                    {uploading === shape ? (
                      <Loader2 className="absolute size-5 animate-spin text-primary" aria-hidden="true" />
                    ) : null}
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground" title={MOUTH_LABELS[shape]}>
                    <span className="font-mono font-medium text-foreground">{shape}</span> {MOUTH_LABELS[shape]}
                  </p>
                  <div className="flex gap-1">
                    <input
                      id={inputId}
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ''
                        if (file) void uploadShape(shape, file)
                      }}
                    />
                    <Button
                      size="icon-xs"
                      variant="outline"
                      aria-label={`Enviar imagem da boca ${shape}`}
                      title="Enviar imagem"
                      onClick={() => document.getElementById(inputId)?.click()}
                    >
                      <Upload aria-hidden="true" />
                    </Button>
                    {id ? (
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Tirar a imagem da boca ${shape}`}
                        title="Tirar imagem"
                        onClick={() => void patch({ mouths: { [shape]: null } }).catch((err) => onError(errorMessage(err)))}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        {ready ? (
          <div className="flex flex-wrap items-center gap-4 rounded-lg border p-3">
            <div className="grid aspect-[4/5] w-24 shrink-0 place-items-center overflow-hidden rounded-md bg-muted/40">
              <img
                src={fileUrl(testImage ?? mouthAsset(avatar.mouths, 'X') ?? '')}
                alt="Avatar falando"
                className="size-full object-contain"
              />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Testar a boca com a sua voz</p>
              <p className="text-xs text-muted-foreground">
                {avatar.voiceSamples.length === 0
                  ? 'Grave a voz abaixo para testar.'
                  : testing
                    ? testing.source === 'rhubarb'
                      ? 'Boca pelo Rhubarb (sons da fala).'
                      : 'Boca pelo volume da voz.'
                    : 'Toca a primeira gravação com a boca acompanhando, como no vídeo.'}
              </p>
              {testing ? (
                <Button size="sm" variant="outline" onClick={stopTest}>
                  <Square aria-hidden="true" />
                  Parar
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={avatar.voiceSamples.length === 0 || loadingTest}
                  onClick={() => void test()}
                >
                  {loadingTest ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
                  {loadingTest ? 'Calculando as bocas…' : 'Testar'}
                </Button>
              )}
            </div>
          </div>
        ) : null}

        <RhubarbEngine />
      </CardContent>
    </Card>
  )
}
