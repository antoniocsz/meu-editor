'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { VideoCaption, VideoClip, VideoOverlay } from '@saas/contracts'

export function PreviewPlayer({
  clips,
  captions,
  overlays,
  audioAssetId,
  audioVolume,
  width,
  height
}: {
  clips: VideoClip[]
  captions: VideoCaption[]
  overlays: VideoOverlay[]
  audioAssetId: string | null
  audioVolume: number
  width: number
  height: number
}) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)

  const durations = useMemo(
    () => clips.map((clip) => Math.max(0, clip.trimEnd - clip.trimStart)),
    [clips]
  )
  const starts = useMemo(
    () => durations.map((_, i) => durations.slice(0, i).reduce((a, b) => a + b, 0)),
    [durations]
  )
  const total = durations.reduce((a, b) => a + b, 0)
  const clip = clips[index]

  useEffect(() => {
    setIndex(0)
    setTime(0)
    setPlaying(false)
  }, [clips.length])

  useEffect(() => {
    if (!audioRef.current) return
    audioRef.current.volume = Math.min(1, Math.max(0, audioVolume))
  }, [audioVolume, audioAssetId])

  // Troca de clipe: vídeo no trim e áudio no tempo global da timeline.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !clip) return
    video.currentTime = clip.trimStart
    if (audioRef.current) audioRef.current.currentTime = starts[index] ?? 0
  }, [index, clip, starts])

  // Play/pause não reinicia o clipe atual.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !clip) return
    if (playing) {
      void video.play().catch(() => {})
      void audioRef.current?.play().catch(() => {})
    } else {
      video.pause()
      audioRef.current?.pause()
    }
  }, [playing, index, clip])

  const onTime = () => {
    const video = videoRef.current
    if (!video || !clip) return
    const local = video.currentTime
    setTime((starts[index] ?? 0) + Math.max(0, local - clip.trimStart))
    if (local >= clip.trimEnd) {
      if (index < clips.length - 1) setIndex(index + 1)
      else {
        setPlaying(false)
        setTime(0)
        if (audioRef.current) audioRef.current.currentTime = 0
      }
    }
  }

  const activeCaption = captions.find((caption) => time >= caption.start && time <= caption.end)
  const activeOverlay = overlays.find((overlay) => time >= overlay.start && time <= overlay.end)

  return (
    <div className="space-y-3">
      {/* Altura limitada à tela: um 9:16 na largura toda passava de 1.500px e escondia os controles. */}
      <div
        className="relative mx-auto overflow-hidden rounded-md border bg-black"
        style={{ width: `min(100%, calc(58vh * ${width} / ${height}))` }}
      >
        {clip ? (
          <video
            key={`${clip.assetId}-${index}`}
            ref={videoRef}
            src={`/api/assets/${clip.assetId}/file`}
            className="w-full"
            style={{ aspectRatio: `${width} / ${height}` }}
            onTimeUpdate={onTime}
            onEnded={() => setIndex((current) => Math.min(current + 1, clips.length - 1))}
            muted={false}
            playsInline
          />
        ) : (
          <div
            className="flex items-center justify-center px-4 text-center text-sm text-muted-foreground"
            style={{ aspectRatio: `${width} / ${height}` }}
          >
            Adicione clipes para pré-visualizar
          </div>
        )}

        {activeOverlay ? (
          <div
            className={`pointer-events-none absolute left-0 right-0 px-6 text-center text-2xl font-bold text-white drop-shadow ${
              activeOverlay.position === 'top'
                ? 'top-6'
                : activeOverlay.position === 'center'
                  ? 'top-1/2 -translate-y-1/2'
                  : 'bottom-6'
            }`}
          >
            {activeOverlay.text}
          </div>
        ) : null}

        {activeCaption ? (
          <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded bg-black/70 px-3 py-1 text-sm text-white">
            {activeCaption.text}
          </div>
        ) : null}
      </div>

      {audioAssetId ? (
        <audio ref={audioRef} src={`/api/assets/${audioAssetId}/file`} loop aria-hidden="true" />
      ) : null}

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <button
          type="button"
          className="rounded-md border border-input px-3 py-1.5 text-sm text-foreground hover:bg-accent"
          onClick={() => {
            if (!playing && index >= clips.length - 1) setIndex(0)
            setPlaying((value) => !value)
          }}
          disabled={clips.length === 0}
        >
          {playing ? 'Pausar' : 'Play'}
        </button>
        <span>
          {time.toFixed(1)}s / {total.toFixed(1)}s
        </span>
        <span>
          clipe {clips.length ? index + 1 : 0}/{clips.length}
        </span>
        {audioAssetId ? <span>áudio {Math.round(audioVolume * 100)}%</span> : null}
      </div>

      <div className="flex h-3 overflow-hidden rounded-full border" aria-hidden="true">
        {clips.map((item, i) => (
          <div
            key={item.id}
            className={`h-full border-r border-black/30 ${i === index ? 'bg-emerald-500' : 'bg-muted-foreground/40'}`}
            style={{ width: `${total > 0 ? (durations[i]! / total) * 100 : 0}%` }}
            title={`${item.name} (${durations[i]!.toFixed(1)}s)`}
          />
        ))}
      </div>
    </div>
  )
}
