'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, RefreshCw, Square } from 'lucide-react'
import { VOICE_READING_TEXTS, VOICE_SAMPLE_LIMITS } from '@saas/contracts'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

type Phase = 'idle' | 'starting' | 'recording' | 'review' | 'saving'

/** Opus em webm é o que Chromium/Electron gravam melhor; os outros são alternativas. */
const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return ''
  return MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? ''
}

function clock(seconds: number) {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

function micError(err: unknown) {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'O acesso ao microfone foi negado. Libere o microfone para o editor nas configurações de privacidade do Windows e tente de novo.'
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'Nenhum microfone encontrado. Conecte um microfone e clique em Gravar de novo.'
  }
  if (name === 'NotReadableError') {
    return 'O microfone está sendo usado por outro programa. Feche o outro programa e tente de novo.'
  }
  return 'Não foi possível abrir o microfone.'
}

/** Nível de 0 a 1 (RMS com ganho) do pedaço de áudio mais recente. */
function levelOf(analyser: AnalyserNode, buffer: Float32Array<ArrayBuffer>) {
  analyser.getFloatTimeDomainData(buffer)
  let sum = 0
  for (const value of buffer) sum += value * value
  return Math.min(1, Math.sqrt(sum / buffer.length) * 4)
}

/**
 * Grava a voz no microfone com medidor de nível e tempo, deixa ouvir antes de salvar e entrega
 * o arquivo para `onSave`. O áudio sai sem cancelamento de eco, supressão de ruído ou ganho
 * automático: o processamento do navegador deixa a voz artificial para a clonagem.
 */
export function VoiceRecorder({
  onSave,
  disabled,
  script,
  saveLabel = 'Salvar na voz',
  minSeconds = VOICE_SAMPLE_LIMITS.minSeconds
}: {
  /** Recebe também o texto que estava na tela para ler. */
  onSave: (file: File, text: string | null) => Promise<boolean>
  disabled?: boolean
  /** Texto a ler (fala do roteiro); sem ele, mostra os textos de treino da voz. */
  script?: string
  saveLabel?: string
  minSeconds?: number
}) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState('default')
  const [elapsed, setElapsed] = useState(0)
  const [level, setLevel] = useState(0)
  const [peak, setPeak] = useState(0)
  const [take, setTake] = useState<{ file: File; url: string } | null>(null)
  const [textIndex, setTextIndex] = useState(0)

  const stream = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const audioContext = useRef<AudioContext | null>(null)
  const frame = useRef(0)

  const loadDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const all = await navigator.mediaDevices.enumerateDevices()
    setDevices(all.filter((device) => device.kind === 'audioinput' && device.deviceId))
  }, [])

  const release = useCallback(() => {
    cancelAnimationFrame(frame.current)
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    void audioContext.current?.close().catch(() => undefined)
    audioContext.current = null
    setLevel(0)
  }, [])

  useEffect(() => {
    void loadDevices()
    navigator.mediaDevices?.addEventListener?.('devicechange', loadDevices)
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', loadDevices)
      if (recorder.current?.state === 'recording') recorder.current.stop()
      release()
    }
  }, [loadDevices, release])

  useEffect(() => () => {
    if (take) URL.revokeObjectURL(take.url)
  }, [take])

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }, [])

  // Para sozinho no limite de duração de uma amostra.
  useEffect(() => {
    if (phase === 'recording' && elapsed >= VOICE_SAMPLE_LIMITS.maxSeconds) stop()
  }, [phase, elapsed, stop])

  const start = async () => {
    setError(null)
    setTake(null)
    setPeak(0)
    setElapsed(0)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Este navegador não grava áudio. Use o app desktop do editor ou envie um arquivo pronto.')
      return
    }
    setPhase('starting')
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(deviceId === 'default' ? {} : { deviceId: { exact: deviceId } }),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1
        }
      })
      stream.current = media
      // Com a permissão dada, os microfones passam a ter nome.
      void loadDevices()

      const context = new AudioContext()
      audioContext.current = context
      // Sem o gesto do usuário o contexto nasce suspenso e o medidor ficaria parado em zero.
      await context.resume().catch(() => undefined)
      const analyser = context.createAnalyser()
      analyser.fftSize = 2048
      context.createMediaStreamSource(media).connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      const startedAt = performance.now()
      const tick = () => {
        const value = levelOf(analyser, samples)
        setLevel(value)
        setPeak((current) => Math.max(current, value))
        setElapsed((performance.now() - startedAt) / 1000)
        frame.current = requestAnimationFrame(tick)
      }
      tick()

      const mimeType = pickMime()
      const options = mimeType ? { mimeType, audioBitsPerSecond: 128_000 } : {}
      const rec = new MediaRecorder(media, options)
      const chunks: Blob[] = []
      rec.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      }
      rec.onstop = () => {
        release()
        const type = rec.mimeType || mimeType || 'audio/webm'
        const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm'
        const blob = new Blob(chunks, { type })
        if (blob.size === 0) {
          setPhase('idle')
          setError('A gravação veio vazia. Tente de novo.')
          return
        }
        const file = new File([blob], `gravacao.${ext}`, { type })
        setTake({ file, url: URL.createObjectURL(blob) })
        setPhase('review')
      }
      recorder.current = rec
      rec.start(1000)
      setPhase('recording')
    } catch (err) {
      release()
      setPhase('idle')
      setError(micError(err))
    }
  }

  const save = async () => {
    if (!take) return
    setPhase('saving')
    const shown = script === undefined ? (VOICE_READING_TEXTS[textIndex] ?? null) : script || null
    const ok = await onSave(take.file, shown)
    if (ok) {
      setTake(null)
      setElapsed(0)
      setPhase('idle')
      if (script === undefined) setTextIndex((index) => (index + 1) % VOICE_READING_TEXTS.length)
    } else {
      setPhase('review')
    }
  }

  const discard = () => {
    setTake(null)
    setElapsed(0)
    setPhase('idle')
  }

  const recording = phase === 'recording'
  const micItems = [
    { value: 'default', label: 'Padrão do sistema' },
    ...devices
      .filter((device) => device.deviceId !== 'default' && device.deviceId !== 'communications')
      .map((device, index) => ({ value: device.deviceId, label: device.label || `Microfone ${index + 1}` }))
  ]
  const tooShort = phase === 'review' && elapsed < minSeconds
  const quiet = phase === 'review' && peak < 0.08

  return (
    <div className="space-y-4">
      {script !== undefined ? (
        <div className="rounded-lg border bg-muted/40 p-4">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Leia a fala</p>
          <p className="text-base leading-relaxed">{script || 'Fala sem texto.'}</p>
        </div>
      ) : (
        <div className="rounded-lg border bg-muted/40 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Leia em voz alta ({textIndex + 1} de {VOICE_READING_TEXTS.length})
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={recording}
              onClick={() => setTextIndex((index) => (index + 1) % VOICE_READING_TEXTS.length)}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Outro texto
            </Button>
          </div>
          <p className="text-base leading-relaxed">{VOICE_READING_TEXTS[textIndex]}</p>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 space-y-1.5">
          <label className="text-sm font-medium" id="mic-label">
            Microfone
          </label>
          <Select
            value={deviceId}
            onValueChange={(value) => value && setDeviceId(value)}
            disabled={recording || phase === 'starting'}
            items={micItems}
          >
            <SelectTrigger aria-labelledby="mic-label" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {micItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {recording ? (
          <Button type="button" variant="destructive" onClick={stop}>
            <Square className="size-4" aria-hidden="true" />
            Parar
          </Button>
        ) : (
          <Button
            type="button"
            onClick={start}
            disabled={disabled || phase === 'starting' || phase === 'saving' || phase === 'review'}
          >
            <Mic className="size-4" aria-hidden="true" />
            {phase === 'starting' ? 'Abrindo o microfone…' : 'Gravar'}
          </Button>
        )}
      </div>

      {recording ? (
        <div className="space-y-1.5" aria-live="polite">
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 font-medium text-destructive">
              <span className="size-2 animate-pulse rounded-full bg-destructive" aria-hidden="true" />
              Gravando {clock(elapsed)}
            </span>
            <span className="text-muted-foreground">até {clock(VOICE_SAMPLE_LIMITS.maxSeconds)}</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-muted"
            role="meter"
            aria-label="Nível do microfone"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(level * 100)}
          >
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-75',
                level > 0.9 ? 'bg-destructive' : level < 0.08 ? 'bg-muted-foreground/50' : 'bg-primary'
              )}
              style={{ width: `${Math.round(level * 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {level > 0.9
              ? 'Alto demais: afaste um pouco o microfone.'
              : 'Fale no seu tom normal, como nos vídeos. A barra deve passar do meio quando você fala.'}
          </p>
        </div>
      ) : null}

      {take && (phase === 'review' || phase === 'saving') ? (
        <div className="space-y-3 rounded-lg border p-4">
          <p className="text-sm font-medium">Ouça antes de salvar ({clock(elapsed)})</p>
          <audio controls src={take.url} className="w-full" />
          {tooShort ? (
            <p className="text-sm text-destructive">
              Curta demais: grave pelo menos {minSeconds} segundos.
            </p>
          ) : quiet ? (
            <p className="text-sm text-amber-600 dark:text-amber-400">
              O som ficou baixo. Se não der para ouvir bem, grave de novo mais perto do microfone.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={save} disabled={phase === 'saving' || tooShort}>
              {phase === 'saving' ? 'Salvando…' : saveLabel}
            </Button>
            <Button type="button" variant="outline" onClick={discard} disabled={phase === 'saving'}>
              Descartar
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
