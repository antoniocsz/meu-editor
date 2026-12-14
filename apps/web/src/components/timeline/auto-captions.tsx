'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type {
  CaptionStyle,
  TranscribeResult,
  TranscriptionProviderId,
  TranscriptionProviderInfo,
  VideoCaption
} from '@saas/contracts'
import { Captions, Download, Loader2, RotateCw } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { FieldLabel } from '@/components/field-hint'
import { Segmented } from '@/components/segmented'
import { CaptionStyleControl } from '@/components/timeline/caption-style'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const LANGUAGES = [
  { value: 'pt', label: 'Português' },
  { value: 'en', label: 'Inglês' },
  { value: 'es', label: 'Espanhol' },
  { value: 'auto', label: 'Detectar' }
]

const PROVIDER_OPTIONS: { value: TranscriptionProviderId; label: string }[] = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'local', label: 'No computador' }
]

/** O motor local roda na CPU: vídeo longo em máquina fraca leva minutos. */
const TRANSCRIBE_TIMEOUT_MS = 20 * 60 * 1000

const megabytes = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`

/**
 * Painel "Gerar legendas": escolhe o motor e o idioma, transcreve a fala dos clipes e devolve
 * as legendas para a página aplicar (com Desfazer). A transcrição usa a timeline salva, então
 * salva antes quando há alterações pendentes.
 */
export function AutoCaptions({
  contentId,
  hasClips,
  existingCount,
  dirty,
  captionStyle,
  onCaptionStyleChange,
  onSave,
  onApply,
  onClose
}: {
  contentId: string
  hasClips: boolean
  existingCount: number
  dirty: boolean
  captionStyle: CaptionStyle
  onCaptionStyleChange: (style: CaptionStyle) => void
  onSave: () => Promise<boolean>
  onApply: (captions: VideoCaption[]) => void
  onClose: () => void
}) {
  const [providers, setProviders] = useState<TranscriptionProviderInfo[]>([])
  const [provider, setProvider] = useState<TranscriptionProviderId | null>(null)
  const [language, setLanguage] = useState('pt')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadProviders = useCallback(async () => {
    const list = await api.get<TranscriptionProviderInfo[]>('/api/transcription/providers')
    setProviders(list)
    // Primeira escolha: o motor que já funciona; com os dois prontos, a OpenAI (mais rápida).
    setProvider((current) => current ?? list.find((item) => item.available)?.id ?? 'openai')
    return list
  }, [])

  useEffect(() => {
    loadProviders().catch((err) => setError(errorMessage(err)))
  }, [loadProviders])

  const info = providers.find((item) => item.id === provider)
  const local = providers.find((item) => item.id === 'local')?.local
  const downloading = local?.state === 'downloading'

  // Acompanha o download do motor local.
  useEffect(() => {
    if (!downloading) return
    const timer = setTimeout(() => {
      loadProviders().catch((err) => setError(errorMessage(err)))
    }, 1000)
    return () => clearTimeout(timer)
  }, [downloading, providers, loadProviders])

  const install = async () => {
    setError(null)
    try {
      await api.post('/api/transcription/local/install', {})
      await loadProviders()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const generate = async () => {
    if (!provider || running) return
    setError(null)
    setRunning(true)
    try {
      if (dirty && !(await onSave())) return
      const result = await api.post<TranscribeResult>(
        `/api/contents/${contentId}/video/transcribe`,
        { provider, ...(language === 'auto' ? {} : { language }) },
        { timeoutMs: TRANSCRIBE_TIMEOUT_MS }
      )
      if (result.captions.length === 0) {
        setError('Nenhuma fala encontrada no áudio dos clipes.')
        return
      }
      onApply(result.captions)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setRunning(false)
    }
  }

  return (
    <section aria-label="Gerar legendas" className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Captions className="size-4 text-primary" aria-hidden="true" />
          Gerar legendas
        </h2>
        <p className="text-sm text-muted-foreground">
          Transcreve a fala dos clipes e cria legendas curtas no tempo do vídeo. A trilha de música fica de fora.
        </p>
      </div>

      <div className="space-y-1.5">
        <FieldLabel>Motor</FieldLabel>
        <Segmented
          label="Motor de transcrição"
          value={provider ?? 'openai'}
          options={PROVIDER_OPTIONS}
          onChange={setProvider}
          disabled={running}
        />
        {provider === 'openai' ? (
          info?.available ? (
            <p className="text-xs text-muted-foreground">Envia o áudio para a OpenAI · cerca de US$ 0,006 por minuto.</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Precisa da chave da OpenAI.{' '}
              <Link href="/configuracoes" className="font-medium text-primary underline-offset-4 hover:underline">
                Adicionar em Configurações
              </Link>
            </p>
          )
        ) : null}
        {provider === 'local' && local ? <LocalEngine status={local} onInstall={() => void install()} /> : null}
      </div>

      <div className="space-y-1">
        <FieldLabel htmlFor="captions-language">Idioma da fala</FieldLabel>
        <Select value={language} onValueChange={(value) => value && setLanguage(value)} items={LANGUAGES}>
          <SelectTrigger id="captions-language" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LANGUAGES.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <CaptionStyleControl value={captionStyle} onChange={onCaptionStyleChange} disabled={running} />

      {existingCount > 0 ? (
        <p className="text-xs text-muted-foreground">
          Substitui {existingCount === 1 ? 'a legenda atual' : `as ${existingCount} legendas atuais`} — dá para desfazer.
        </p>
      ) : null}
      {!hasClips ? (
        <p className="text-xs text-muted-foreground">Adicione um clipe com fala à timeline primeiro.</p>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void generate()} disabled={!hasClips || !info?.available || running}>
          {running ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Captions aria-hidden="true" />}
          {running ? 'Transcrevendo…' : dirty ? 'Salvar e gerar' : 'Gerar legendas'}
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={running}>
          Cancelar
        </Button>
      </div>
      {running ? (
        <p aria-live="polite" className="text-xs text-muted-foreground">
          {provider === 'local'
            ? 'Rodando no computador — pode levar alguns minutos em vídeos longos.'
            : 'Enviando o áudio e esperando a transcrição…'}
        </p>
      ) : null}
    </section>
  )
}

function LocalEngine({
  status,
  onInstall
}: {
  status: NonNullable<TranscriptionProviderInfo['local']>
  onInstall: () => void
}) {
  if (status.state === 'ready') {
    return <p className="text-xs text-muted-foreground">Roda na sua máquina · o áudio não sai do computador.</p>
  }
  if (status.state === 'downloading') {
    const percent = Math.round((status.progress ?? 0) * 100)
    return (
      <div className="space-y-1" aria-live="polite">
        <div
          role="progressbar"
          aria-label="Baixando o motor local"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">Baixando o motor local… {percent}%</p>
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {status.state === 'error' && status.message ? (
        <p role="alert" className="text-xs text-destructive">
          {status.message}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Baixa uma vez o whisper.cpp e o modelo de fala ({megabytes(status.downloadBytes)}). Depois funciona sem
        internet e o áudio não sai do computador.
      </p>
      <Button size="sm" variant="outline" onClick={onInstall}>
        {status.state === 'error' ? <RotateCw aria-hidden="true" /> : <Download aria-hidden="true" />}
        {status.state === 'error' ? 'Tentar de novo' : `Baixar motor (${megabytes(status.downloadBytes)})`}
      </Button>
    </div>
  )
}
