'use client'

import type { PointerEvent, ReactNode } from 'react'
import { lineEnd, type NarrationLine, type VideoCaption, type VideoClip, type VideoOverlay } from '@saas/contracts'
import { cn } from '@/lib/utils'

export type TimelineSelection =
  | { kind: 'clip'; id: string }
  | { kind: 'caption'; id: string }
  | { kind: 'overlay'; id: string }
  | { kind: 'line'; id: string }
  | { kind: 'audio' }
  | { kind: 'new-clip' }

const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300]

/** Passo da régua que dá entre 4 e 8 marcas para a duração. */
function tickStep(duration: number) {
  return TICK_STEPS.find((step) => duration / step <= 8) ?? 600
}

function seconds(value: number) {
  return `${value.toFixed(1).replace('.', ',')} s`
}

const TONE = {
  clip: 'bg-secondary text-foreground',
  caption: 'bg-info-soft text-info-foreground',
  overlay: 'bg-warning-soft text-warning-foreground',
  voice: 'bg-primary/20 text-foreground',
  audio: 'bg-success-soft text-success-foreground'
} as const

function Block({
  start,
  end,
  duration,
  tone,
  selected,
  label,
  onSelect,
  children
}: {
  start: number
  end: number
  duration: number
  tone: keyof typeof TONE
  selected: boolean
  label: string
  onSelect: () => void
  children: ReactNode
}) {
  const left = (Math.max(0, start) / duration) * 100
  const width = (Math.max(0, end - start) / duration) * 100
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={onSelect}
      className={cn(
        'absolute top-[3px] bottom-[3px] flex min-w-2 items-center overflow-hidden rounded-[5px] px-2 text-xs whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring',
        TONE[tone],
        selected ? 'z-10 ring-2 ring-primary' : 'hover:brightness-125'
      )}
      style={{ left: `${left}%`, width: `${width}%` }}
    >
      <span className="truncate">{children}</span>
    </button>
  )
}

function Track({
  label,
  children,
  empty
}: {
  label: string
  children: ReactNode
  empty?: ReactNode
}) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
      <span className="truncate text-xs font-medium text-muted-foreground">{label}</span>
      <div className="relative h-[34px] rounded-md bg-background">
        {children}
        {empty ? (
          <span className="absolute inset-0 flex items-center px-3 text-xs text-subtle-foreground">
            {empty}
          </span>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Linha do tempo em faixas: Vídeo (clipes em sequência), Legendas, Destaques e Áudio, com
 * régua e cursor de reprodução. Clicar num bloco seleciona; clicar na régua ou no vazio de
 * uma faixa leva o player àquele tempo.
 */
export function TimelineTracks({
  clips,
  captions,
  overlays,
  lines = [],
  audioName,
  audioVolume,
  beats = [],
  bpm = null,
  time,
  selection,
  onSelect,
  onSeek
}: {
  clips: VideoClip[]
  captions: VideoCaption[]
  overlays: VideoOverlay[]
  /** Falas (faixa "Voz"); só as que têm áudio aparecem como bloco. */
  lines?: NarrationLine[]
  audioName: string | null
  audioVolume: number
  /** Batidas da trilha (segundos); a trilha toca a partir do 0 do vídeo. */
  beats?: number[]
  bpm?: number | null
  time: number
  selection: TimelineSelection | null
  onSelect: (selection: TimelineSelection) => void
  onSeek: (time: number) => void
}) {
  const clipsTotal = clips.reduce((sum, clip) => sum + Math.max(0, clip.trimEnd - clip.trimStart), 0)
  const duration = Math.max(
    clipsTotal,
    ...captions.map((caption) => caption.end),
    ...overlays.map((overlay) => overlay.end),
    ...lines.filter((line) => line.assetId).map(lineEnd),
    5
  )
  const visibleBeats = beats.filter((beat) => beat <= duration)
  const step = tickStep(duration)
  const ticks = Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step)

  let cursor = 0
  const clipBlocks = clips.map((clip, index) => {
    const start = cursor
    cursor += Math.max(0, clip.trimEnd - clip.trimStart)
    return { clip, index, start, end: cursor }
  })

  const isSelected = (kind: TimelineSelection['kind'], id?: string) =>
    selection?.kind === kind && (id === undefined || ('id' in selection && selection.id === id))

  const seekFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const area = event.currentTarget.querySelector<HTMLElement>('[data-time-area]')
    if (!area) return
    const rect = area.getBoundingClientRect()
    if (event.clientX < rect.left) return
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    onSeek(ratio * duration)
  }

  return (
    <div className="relative space-y-1.5 select-none" onPointerDown={seekFromPointer}>
      {/* Régua: mesma grade das faixas, para o tempo bater com os blocos. */}
      <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2" aria-hidden="true">
        <span />
        <div data-time-area className="relative h-5 cursor-pointer">
          {visibleBeats.map((beat) => (
            <span
              key={beat}
              className="absolute bottom-0 h-1.5 w-px bg-success/70"
              style={{ left: `${(beat / duration) * 100}%` }}
            />
          ))}
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute top-0 -translate-x-1/2 font-mono text-[11px] text-subtle-foreground first:translate-x-0 first:pl-2.5 last:-translate-x-full"
              style={{ left: `${(tick / duration) * 100}%` }}
            >
              {tick}s
            </span>
          ))}
        </div>
      </div>

      <Track label="Vídeo" empty={clips.length === 0 ? 'Nenhum clipe — use “+ Clipe”' : null}>
        {clipBlocks.map(({ clip, index, start, end }) => (
          <Block
            key={clip.id}
            start={start}
            end={end}
            duration={duration}
            tone="clip"
            selected={isSelected('clip', clip.id)}
            label={`Clipe ${index + 1}: ${clip.name}, ${seconds(end - start)}`}
            onSelect={() => onSelect({ kind: 'clip', id: clip.id })}
          >
            {clip.name}
          </Block>
        ))}
      </Track>

      <Track label="Legendas" empty={captions.length === 0 ? 'Nenhuma legenda' : null}>
        {captions.map((caption) => (
          <Block
            key={caption.id}
            start={caption.start}
            end={caption.end}
            duration={duration}
            tone="caption"
            selected={isSelected('caption', caption.id)}
            label={`Legenda: ${caption.text}, de ${seconds(caption.start)} a ${seconds(caption.end)}`}
            onSelect={() => onSelect({ kind: 'caption', id: caption.id })}
          >
            {caption.text}
          </Block>
        ))}
      </Track>

      <Track label="Destaques" empty={overlays.length === 0 ? 'Nenhum destaque' : null}>
        {overlays.map((overlay) => (
          <Block
            key={overlay.id}
            start={overlay.start}
            end={overlay.end}
            duration={duration}
            tone="overlay"
            selected={isSelected('overlay', overlay.id)}
            label={`Destaque: ${overlay.text}, de ${seconds(overlay.start)} a ${seconds(overlay.end)}`}
            onSelect={() => onSelect({ kind: 'overlay', id: overlay.id })}
          >
            {overlay.text}
          </Block>
        ))}
      </Track>

      {lines.length > 0 ? (
        <Track
          label="Voz"
          empty={lines.every((line) => !line.assetId) ? 'Falas sem áudio — grave ou gere em “Falas”' : null}
        >
          {lines.map((line, index) =>
            line.assetId ? (
              <Block
                key={line.id}
                start={line.start}
                end={lineEnd(line)}
                duration={duration}
                tone="voice"
                selected={isSelected('line', line.id)}
                label={`Fala ${index + 1}: ${line.text}, de ${seconds(line.start)} a ${seconds(lineEnd(line))}`}
                onSelect={() => onSelect({ kind: 'line', id: line.id })}
              >
                {line.text}
              </Block>
            ) : null
          )}
        </Track>
      ) : null}

      <Track label="Áudio">
        <Block
          start={0}
          end={audioName ? Math.max(clipsTotal, 1) : duration}
          duration={duration}
          tone={audioName ? 'audio' : 'clip'}
          selected={isSelected('audio')}
          label={
            audioName
              ? `Trilha: ${audioName}, volume ${Math.round(audioVolume * 100)}%${bpm ? `, ${Math.round(bpm)} BPM` : ''}`
              : 'Adicionar trilha de áudio'
          }
          onSelect={() => onSelect({ kind: 'audio' })}
        >
          {audioName ? (
            <>
              {audioName} · volume {Math.round(audioVolume * 100)}%{bpm ? ` · ${Math.round(bpm)} BPM` : ''}
            </>
          ) : (
            <span className="text-subtle-foreground">+ Trilha de áudio</span>
          )}
        </Block>
        {/* Batidas por cima do bloco da trilha, sem bloquear o clique nele. */}
        <span className="pointer-events-none absolute inset-0 z-20" aria-hidden="true">
          {visibleBeats.map((beat) => (
            <span
              key={beat}
              className="absolute bottom-[5px] h-2 w-px bg-success"
              style={{ left: `${(beat / duration) * 100}%` }}
            />
          ))}
        </span>
      </Track>

      {/* Cursor de reprodução, alinhado à área de tempo das faixas. */}
      <div
        className="pointer-events-none absolute inset-y-0 right-0 left-[calc(5.5rem+0.5rem)]"
        aria-hidden="true"
      >
        <div
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary"
          style={{ left: `${Math.min(100, (time / duration) * 100)}%` }}
        >
          <span className="absolute -top-0.5 left-1/2 size-2.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-primary" />
        </div>
      </div>
    </div>
  )
}
