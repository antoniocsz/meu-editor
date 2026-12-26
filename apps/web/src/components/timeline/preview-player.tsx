'use client'

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { Pause, Play } from 'lucide-react'
import {
  activeWordIndex,
  captionWords,
  DEFAULT_CAPTION_STYLE,
  OVERLAY_LAYOUT,
  overlayMotionAt,
  type CaptionStyle,
  type Narration,
  type VideoCaption,
  type VideoClip,
  type VideoOverlay,
  captionBottom,
  motionOn,
  speakerOf,
  talkSpans,
  visibleCast
} from '@saas/contracts'
import { Button } from '@/components/ui/button'
import { TalkingAvatar } from './talking-avatar'

/** Controle do player para a linha do tempo (clique na régua, "usar tempo atual"). */
export type PreviewControls = {
  seek: (time: number) => void
  /** Toca de `from` a `to` e para (rever a animação de um destaque, por exemplo). */
  playRange: (from: number, to: number) => void
}

/** 72.4 → "01:12.4": minutos com dois dígitos e décimos, em fonte mono. */
export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds)
  const minutes = Math.floor(safe / 60)
  const rest = safe - minutes * 60
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(1).padStart(4, '0')}`
}

/** Atalhos não disparam enquanto se digita ou com um controle de formulário em foco. */
function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="listbox"], [role="combobox"], [role="dialog"]') !== null
  )
}

export function PreviewPlayer({
  clips,
  captions,
  overlays,
  captionStyle = DEFAULT_CAPTION_STYLE,
  audioAssetId,
  audioVolume,
  narration,
  width,
  height,
  maxHeight = '58vh',
  controls,
  onTimeChange
}: {
  clips: VideoClip[]
  captions: VideoCaption[]
  overlays: VideoOverlay[]
  captionStyle?: CaptionStyle
  audioAssetId: string | null
  audioVolume: number
  /** Falas com áudio: cada uma toca no seu tempo. */
  narration?: Narration
  width: number
  height: number
  /** Altura máxima do quadro (CSS); a largura acompanha a proporção. */
  maxHeight?: string
  controls?: Ref<PreviewControls>
  onTimeChange?: (time: number) => void
}) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  // Deslocamento dentro do clipe a aplicar quando a troca de clipe (busca) montar o vídeo.
  const pendingOffset = useRef<number | null>(null)
  const onTimeChangeRef = useRef(onTimeChange)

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
    onTimeChangeRef.current = onTimeChange
  })

  // Durante a reprodução o tempo anda a cada quadro (destaque palavra a palavra); a página só é
  // avisada a cada 0,1 s para não redesenhar a linha do tempo inteira em todo quadro.
  const lastEmitted = useRef(-1)
  useEffect(() => {
    if (playing && Math.abs(time - lastEmitted.current) < 0.1) return
    lastEmitted.current = time
    onTimeChangeRef.current?.(time)
  }, [time, playing])

  useEffect(() => {
    setIndex(0)
    setTime(0)
    setPlaying(false)
  }, [clips.length])

  useEffect(() => {
    if (!audioRef.current) return
    audioRef.current.volume = Math.min(1, Math.max(0, audioVolume))
  }, [audioVolume, audioAssetId])

  // Troca de clipe: vídeo no trim (mais o deslocamento de uma busca) e áudio no tempo global.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !clip) return
    const offset = pendingOffset.current ?? 0
    pendingOffset.current = null
    if (audioRef.current) audioRef.current.currentTime = (starts[index] ?? 0) + offset
    // Vídeo recém-montado (troca de clipe) ainda sem metadados ignora o currentTime:
    // aplica quando carregar.
    const apply = () => {
      video.currentTime = clip.trimStart + offset
    }
    if (video.readyState >= 1) {
      apply()
      return
    }
    video.addEventListener('loadedmetadata', apply, { once: true })
    return () => video.removeEventListener('loadedmetadata', apply)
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

  const seek = (target: number) => {
    if (clips.length === 0) return
    const clamped = Math.min(Math.max(0, target), total)
    let next = starts.findIndex((start, i) => clamped < start + (durations[i] ?? 0))
    if (next < 0) next = clips.length - 1
    const offset = Math.max(0, clamped - (starts[next] ?? 0))
    setTime(clamped)
    if (audioRef.current) audioRef.current.currentTime = clamped
    if (next === index && videoRef.current) {
      videoRef.current.currentTime = (clips[next]?.trimStart ?? 0) + offset
    } else {
      pendingOffset.current = offset
      setIndex(next)
    }
  }

  const stopAt = useRef<number | null>(null)
  const playRange = (from: number, to: number) => {
    if (clips.length === 0) return
    seek(from)
    stopAt.current = Math.min(to, total)
    setPlaying(true)
  }

  const toggle = () => {
    if (clips.length === 0) return
    stopAt.current = null
    if (!playing && time >= total - 0.05) seek(0)
    setPlaying((value) => !value)
  }

  useImperativeHandle(controls, () => ({ seek, playRange }))

  // Espaço reproduz/pausa; J e L voltam/avançam 1 s; K reproduz/pausa.
  const shortcutRef = useRef({ toggle, seek, time })
  useEffect(() => {
    shortcutRef.current = { toggle, seek, time }
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return
      const { toggle: play, seek: go, time: now } = shortcutRef.current
      const key = event.key.toLowerCase()
      if (event.key === ' ') {
        // Num botão em foco, Espaço continua acionando o botão.
        if (event.target instanceof HTMLElement && event.target.closest('button, a')) return
        event.preventDefault()
        play()
      } else if (key === 'k') play()
      else if (key === 'j') go(now - 1)
      else if (key === 'l') go(now + 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const onTime = () => {
    const video = videoRef.current
    if (!video || !clip) return
    const local = video.currentTime
    const now = (starts[index] ?? 0) + Math.max(0, local - clip.trimStart)
    setTime(now)
    if (stopAt.current !== null && now >= stopAt.current) {
      stopAt.current = null
      setPlaying(false)
      return
    }
    if (local >= clip.trimEnd) {
      if (index < clips.length - 1) setIndex(index + 1)
      else {
        setPlaying(false)
        seek(0)
      }
    }
  }

  const onTimeRef = useRef(onTime)
  useEffect(() => {
    onTimeRef.current = onTime
  })
  // `timeupdate` dispara ~4 vezes por segundo: pouco para destacar palavra a palavra.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const tick = () => {
      onTimeRef.current()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  // Falas: o tempo do vídeo manda; cada áudio toca só dentro do seu trecho e é reposicionado
  // quando se afasta mais de 0,25 s (busca, troca de clipe).
  const voiceRefs = useRef(new Map<string, HTMLAudioElement>())
  const voiced = useMemo(
    () => (narration?.lines ?? []).filter((line) => line.assetId && line.duration > 0),
    [narration?.lines]
  )
  const voiceVolume = Math.min(1, Math.max(0, narration?.volume ?? 1))
  // Avatares na tela, cada um com as falas dele (memorizado: a lista não muda a cada quadro).
  const cast = useMemo(() => {
    if (!narration) return []
    const dynamic = motionOn(narration)
    return visibleCast(narration).map((member) => {
      const lines = narration.lines.filter((line) => speakerOf(narration, line) === member.avatarId)
      const voicedLines = lines.filter((line) => line.assetId && line.duration > 0)
      return { ...member, lines, spans: dynamic ? talkSpans(voicedLines) : null }
    })
  }, [narration])
  // Caixas dos avatares na tela: a legenda sobe acima dos que ficam embaixo.
  const [boxes, setBoxes] = useState<Record<string, { x: number; y: number; width: number; height: number }>>({})
  const reportBox = useCallback(
    (avatarId: string, box: { x: number; y: number; width: number; height: number } | null) =>
      setBoxes((current) => {
        const same = box && current[avatarId] && JSON.stringify(current[avatarId]) === JSON.stringify(box)
        if (same || (!box && !current[avatarId])) return current
        const next = { ...current }
        if (box) next[avatarId] = box
        else delete next[avatarId]
        return next
      }),
    []
  )
  const captionLift = captionBottom(
    height,
    cast.flatMap((member) => {
      const box = boxes[member.avatarId]
      return box ? [{ position: member.display.position, box }] : []
    }),
    0
  )
  useEffect(() => {
    for (const line of voiced) {
      const element = voiceRefs.current.get(line.id)
      if (!element) continue
      element.volume = voiceVolume
      const local = time - line.start
      if (playing && local >= 0 && local < line.duration) {
        if (Math.abs(element.currentTime - local) > 0.25) element.currentTime = local
        if (element.paused) void element.play().catch(() => {})
      } else if (!element.paused) {
        element.pause()
      }
    }
  }, [time, playing, voiced, voiceVolume])

  const activeCaption = captions.find((caption) => time >= caption.start && time <= caption.end)
  const activeOverlay = overlays.find((overlay) => time >= overlay.start && time <= overlay.end)

  return (
    <div className="space-y-3">
      {/* Altura limitada à tela: um 9:16 na largura toda passava de 1.500px e escondia os controles. */}
      <div
        className="@container relative mx-auto overflow-hidden rounded-md border bg-black"
        style={{ width: `min(100%, calc(${maxHeight} * ${width} / ${height}))` }}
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

        {cast.map((member) => (
          <TalkingAvatar
            key={member.avatarId}
            avatarId={member.avatarId}
            display={member.display}
            lines={member.lines}
            phase={member.phase}
            spans={member.spans}
            onBox={(box) => reportBox(member.avatarId, box)}
            time={time}
            width={width}
            height={height}
          />
        ))}

        {activeOverlay ? (
          <OverlayView overlay={activeOverlay} time={time} width={width} height={height} />
        ) : null}

        {activeCaption ? (
          <CaptionView
            caption={activeCaption}
            style={captionStyle}
            time={time}
            width={width}
            height={height}
            lift={captionLift / height}
          />
        ) : null}
      </div>

      {voiced.map((line) => (
        <audio
          key={line.id}
          ref={(element) => {
            if (element) voiceRefs.current.set(line.id, element)
            else voiceRefs.current.delete(line.id)
          }}
          src={`/api/assets/${line.assetId}/file`}
          preload="auto"
          aria-hidden="true"
        />
      ))}

      {audioAssetId ? (
        <audio ref={audioRef} src={`/api/assets/${audioAssetId}/file`} loop aria-hidden="true" />
      ) : null}

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <Button
          variant="outline"
          size="sm"
          onClick={toggle}
          disabled={clips.length === 0}
          aria-label={playing ? 'Pausar' : 'Reproduzir'}
        >
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {playing ? 'Pausar' : 'Play'}
        </Button>
        <span className="font-mono text-sm text-foreground" aria-label="Tempo atual e duração total">
          {formatTime(time)} <span className="text-subtle-foreground">/ {formatTime(total)}</span>
        </span>
        <span className="text-subtle-foreground">
          <kbd className="font-mono">Espaço</kbd> reproduz · <kbd className="font-mono">J K L</kbd> navegam
        </span>
      </div>
    </div>
  )
}

/**
 * Destaque no player com a geometria e a animação do render (`OVERLAY_LAYOUT` e as curvas de
 * `overlayMotionAt`). Medidas em `cqw`: frações da largura do contêiner, que é a do quadro.
 */
function OverlayView({
  overlay,
  time,
  width,
  height
}: {
  overlay: VideoOverlay
  time: number
  width: number
  height: number
}) {
  const motion = overlayMotionAt(overlay.animation, overlay.start, overlay.end, time)
  const toCqw = (pixels: number) => `${(pixels / width) * 100}cqw`
  const size = Math.min(width, height) * OVERLAY_LAYOUT.fontSize
  const margin = toCqw(height * OVERLAY_LAYOUT.edgeMargin)
  const anchor =
    overlay.position === 'top'
      ? { top: margin, transformOrigin: 'center top' }
      : overlay.position === 'center'
        ? { top: '50%', transformOrigin: 'center center' }
        : { bottom: margin, transformOrigin: 'center bottom' }
  const centerShift = overlay.position === 'center' ? ' translateY(-50%)' : ''

  return (
    <div
      className="pointer-events-none absolute inset-x-[4%] z-10 flex justify-center text-center font-sans font-bold text-white"
      style={{
        ...anchor,
        fontSize: toCqw(size),
        lineHeight: 1.15,
        opacity: motion.alpha,
        transform: `translateY(${toCqw(height * motion.offsetY)})${centerShift} scale(${motion.scale})`
      }}
    >
      <span
        className="bg-black/35"
        style={{ padding: `${OVERLAY_LAYOUT.boxPadding}em`, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}
      >
        {overlay.text}
      </span>
    </div>
  )
}

/**
 * Legenda no player, no mesmo estilo do render. Os tamanhos seguem as proporções do ASS
 * (`CAPTION_LAYOUT` no render): fração do lado menor do quadro, em `cqw` do contêiner.
 */
function CaptionView({
  caption,
  style,
  time,
  width,
  height,
  lift
}: {
  caption: VideoCaption
  style: CaptionStyle
  time: number
  width: number
  height: number
  /** Com avatar embaixo: distância mínima até a base, em fração da altura (0 = a de sempre). */
  lift: number
}) {
  const above = `${(lift * 100).toFixed(2)}%`
  if (style.preset === 'box') {
    return (
      <div
        className="pointer-events-none absolute inset-x-3 z-10 flex justify-center"
        style={{ bottom: lift > 0 ? `max(1rem, ${above})` : '1rem' }}
      >
        <span className="rounded bg-black/70 px-3 py-1 text-center text-sm text-white">{caption.text}</span>
      </div>
    )
  }
  const words = captionWords(caption)
  const active = activeWordIndex(words, time)
  // Lado menor em relação à largura: 1 em vídeo vertical/quadrado, altura/largura no horizontal.
  const shortSide = Math.min(1, height / width)
  const size = (style.preset === 'word' ? 11 : 6.8) * shortSide
  const outline = '0 0 0.08em #000, 0.04em 0.04em 0 #000, -0.04em -0.04em 0 #000, 0.04em -0.04em 0 #000, -0.04em 0.04em 0 #000'

  return (
    <div
      className="pointer-events-none absolute inset-x-[7%] z-10 flex justify-center text-center font-sans font-extrabold leading-tight text-white"
      style={{ bottom: lift > 0 ? `max(12%, ${above})` : '12%', fontSize: `${size}cqw`, textShadow: outline }}
    >
      {style.preset === 'word' ? (
        <span style={{ color: style.color }}>{words[Math.max(0, active)]?.text}</span>
      ) : (
        <span>
          {words.map((word, index) => (
            <span key={index} style={index === active ? { color: style.color } : undefined}>
              {index > 0 ? ' ' : ''}
              {word.text}
            </span>
          ))}
        </span>
      )}
    </div>
  )
}
