'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Loader2, Play, Square } from 'lucide-react'
import {
  DEFAULT_OPENROUTER_SPEECH_MODEL,
  NATURAL_SPEECH_STYLE,
  voiceLabel,
  type Avatar,
  type AvatarVoice,
  type SpeechModelInfo,
  type SpeechProviderId,
  type SpeechProviderInfo
} from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldLabel } from '@/components/field-hint'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

/** Valor da lista de vozes que quer dizer "clonar das gravações" (`voice: null`). */
const MY_VOICE = '__minha-voz__'
const PREVIEW_TIMEOUT_MS = 180_000

const sameVoice = (a: AvatarVoice, b: AvatarVoice) =>
  a.provider === b.provider && a.model === b.model && a.voice === b.voice && a.style === b.style

/** Voz inicial ao trocar de modelo: a própria voz se clona, senão a primeira em português. */
function defaultVoiceFor(model: SpeechModelInfo | undefined): string | null {
  if (!model || model.cloning) return null
  return model.portugueseVoices[0] ?? model.voices[0] ?? null
}

/** Resumo do modelo em português (a descrição do catálogo vem em inglês). */
function modelSummary(model: SpeechModelInfo): string {
  const parts: string[] = []
  if (model.cloning) parts.push('Clona a sua voz a partir das gravações')
  if (model.voices.length > 0) {
    const pt = model.portugueseVoices.length
    parts.push(
      `${model.voices.length} ${model.voices.length === 1 ? 'voz pronta' : 'vozes prontas'}` +
        (pt > 0 ? `, ${pt} em português` : ', nenhuma com nome em português')
    )
  }
  return `${parts.join(' · ')}.`
}

/**
 * Escolhe quem gera as falas do avatar: ElevenLabs (clona uma vez na conta) ou OpenRouter (clona a
 * cada fala com um trecho das gravações, ou usa uma voz pronta do modelo). "Ouvir teste" gera uma
 * frase curta sem salvar nada.
 */
export function VoiceProviderCard({
  avatar,
  onChange,
  onError
}: {
  avatar: Avatar
  onChange: (avatar: Avatar) => void
  onError: (message: string | null) => void
}) {
  const [draft, setDraft] = useState<AvatarVoice>(avatar.voice)
  const [providers, setProviders] = useState<SpeechProviderInfo[] | null>(null)
  const [models, setModels] = useState<SpeechModelInfo[] | null>(null)
  const [modelsError, setModelsError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Só volta ao salvo quando o avatar ou a voz salva mudam de fato (a página recarrega a lista).
  const { provider: savedProvider, model: savedModel, voice: savedVoice, style: savedStyle } = avatar.voice
  useEffect(
    () => setDraft({ provider: savedProvider, model: savedModel, voice: savedVoice, style: savedStyle }),
    [avatar.id, savedProvider, savedModel, savedVoice, savedStyle]
  )

  useEffect(() => {
    api
      .get<SpeechProviderInfo[]>('/api/speech/providers')
      .then(setProviders)
      .catch(() => setProviders([]))
  }, [])

  const wantsModels = draft.provider === 'openrouter'
  useEffect(() => {
    if (!wantsModels || models) return
    api
      .get<SpeechModelInfo[]>('/api/speech/openrouter/models', { timeoutMs: 40_000 })
      .then((list) => {
        setModels(list)
        setModelsError(null)
      })
      .catch((err) => setModelsError(errorMessage(err)))
  }, [wantsModels, models])

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl]
  )

  const info = (id: SpeechProviderId) => providers?.find((item) => item.id === id)
  const model = models?.find((item) => item.id === draft.model)
  const dirty = !sameVoice(draft, avatar.voice)
  const hasSamples = avatar.voiceSamples.length > 0

  const modelItems = useMemo(
    () => (models ?? []).map((item) => ({ value: item.id, label: item.name })),
    [models]
  )
  const voiceItems = useMemo(() => {
    const items: Array<{ value: string; label: string }> = []
    if (model?.cloning) items.push({ value: MY_VOICE, label: 'Minha voz (das gravações)' })
    for (const voice of model?.voices ?? []) items.push({ value: voice, label: voiceLabel(voice) })
    return items
  }, [model])
  const otherVoices = (model?.voices ?? []).filter((voice) => !model?.portugueseVoices.includes(voice))

  const chooseProvider = (provider: SpeechProviderId) => {
    if (provider === 'elevenlabs') return setDraft({ provider, model: null, voice: null, style: null })
    const keep = avatar.voice.provider === 'openrouter' ? avatar.voice : null
    setDraft(keep ?? { provider, model: DEFAULT_OPENROUTER_SPEECH_MODEL, voice: null, style: NATURAL_SPEECH_STYLE })
  }

  const chooseModel = (id: string) => {
    const next = models?.find((item) => item.id === id)
    // O jeito de falar continua ao trocar de modelo; volta ao natural se estava vazio.
    setDraft((current) => ({
      provider: 'openrouter',
      model: id,
      voice: defaultVoiceFor(next),
      style: next?.instructions ? (current.style ?? NATURAL_SPEECH_STYLE) : current.style
    }))
  }

  const save = async () => {
    setSaving(true)
    onError(null)
    try {
      onChange(await api.patch<Avatar>(`/api/avatars/${avatar.id}`, { voice: draft }))
    } catch (err) {
      onError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const preview = async () => {
    if (playing) {
      audioRef.current?.pause()
      setPlaying(false)
      return
    }
    setPreviewing(true)
    onError(null)
    try {
      const response = await fetch(`/api/avatars/${avatar.id}/voice-preview`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ voice: draft }),
        signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS)
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `o teste falhou (${response.status})`)
      }
      const url = URL.createObjectURL(await response.blob())
      setPreviewUrl(url)
      const audio = new Audio(url)
      audioRef.current = audio
      audio.onended = () => setPlaying(false)
      setPlaying(true)
      await audio.play()
    } catch (err) {
      setPlaying(false)
      onError(errorMessage(err))
    } finally {
      setPreviewing(false)
    }
  }

  const routerInfo = info('openrouter')
  const elevenInfo = info('elevenlabs')
  const selectedInfo = draft.provider === 'openrouter' ? routerInfo : elevenInfo
  const cloningWithoutSamples = draft.provider === 'openrouter' && !draft.voice && !hasSamples
  const needsVoice = draft.provider === 'openrouter' && model && !model.cloning && !draft.voice

  return (
    <Card>
      <CardHeader>
        <CardTitle>Serviço da voz</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">
          Quem gera as falas do roteiro com a voz de {avatar.name}. Gravar a fala no microfone, no editor, funciona
          sem nenhum serviço.
        </p>

        <div className="flex flex-wrap gap-1 rounded-lg border p-1" role="tablist" aria-label="Serviço da voz">
          {(
            [
              ['elevenlabs', 'ElevenLabs'],
              ['openrouter', 'OpenRouter']
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={draft.provider === value}
              onClick={() => chooseProvider(value)}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                draft.provider === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {providers && selectedInfo && !selectedInfo.available ? (
          <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
            {draft.provider === 'openrouter'
              ? 'Falta a chave do OpenRouter (a mesma das imagens).'
              : 'Falta a chave da ElevenLabs.'}{' '}
            <Link href="/configuracoes" className="font-medium text-primary underline-offset-4 hover:underline">
              Abrir Configurações
            </Link>
          </p>
        ) : null}

        {draft.provider === 'elevenlabs' ? (
          <p className="text-sm text-muted-foreground">
            Clona a sua voz uma vez e guarda na sua conta da ElevenLabs. A clonagem pede o plano Starter ou acima.
          </p>
        ) : (
          <div className="space-y-4">
            {modelsError ? (
              <p className="text-sm text-destructive">{modelsError}</p>
            ) : !models ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Carregando os modelos do OpenRouter…
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <FieldLabel htmlFor="voice-model">Modelo</FieldLabel>
                  <Select
                    value={draft.model ?? ''}
                    onValueChange={(value) => value && chooseModel(String(value))}
                    items={modelItems}
                  >
                    <SelectTrigger id="voice-model" className="w-full">
                      <SelectValue placeholder="Escolha um modelo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>Sugeridos para português</SelectLabel>
                        {models
                          .filter((item) => item.recommended)
                          .map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.cloning ? `${item.name} · clona a voz` : item.name}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                      <SelectGroup>
                        <SelectLabel>Outros modelos</SelectLabel>
                        {models
                          .filter((item) => !item.recommended)
                          .map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.cloning ? `${item.name} · clona a voz` : item.name}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <FieldLabel htmlFor="voice-voice">Voz</FieldLabel>
                  {voiceItems.length === 0 ? (
                    <p className="pt-2 text-sm text-muted-foreground">
                      {model ? 'Este modelo não publica a lista de vozes.' : 'Escolha um modelo.'}
                    </p>
                  ) : (
                    <Select
                      value={draft.voice ?? MY_VOICE}
                      onValueChange={(value) =>
                        setDraft((current) => ({
                          ...current,
                          voice: !value || value === MY_VOICE ? null : String(value)
                        }))
                      }
                      items={voiceItems}
                    >
                      <SelectTrigger id="voice-voice" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {model?.cloning ? (
                          <SelectItem value={MY_VOICE}>Minha voz (das gravações)</SelectItem>
                        ) : null}
                        {model && model.portugueseVoices.length > 0 ? (
                          <SelectGroup>
                            <SelectLabel>Em português</SelectLabel>
                            {model.portugueseVoices.map((voice) => (
                              <SelectItem key={voice} value={voice}>
                                {voiceLabel(voice)}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ) : null}
                        {otherVoices.length > 0 ? (
                          <SelectGroup>
                            <SelectLabel>{model?.portugueseVoices.length ? 'Outras vozes' : 'Vozes prontas'}</SelectLabel>
                            {otherVoices.map((voice) => (
                              <SelectItem key={voice} value={voice}>
                                {voiceLabel(voice)}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ) : null}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>
            )}

            {model ? <p className="text-xs text-muted-foreground">{modelSummary(model)}</p> : null}

            {cloningWithoutSamples ? (
              <p className="text-sm text-muted-foreground">Grave a sua voz no card acima para este modelo clonar.</p>
            ) : draft.provider === 'openrouter' && !draft.voice ? (
              <p className="text-xs text-muted-foreground">
                Cada fala leva um trecho limpo das suas gravações (a mais nova com texto lido, ou até 28 s delas) para o OpenRouter, que repassa ao provedor do modelo. Nada fica
                guardado na sua conta.
              </p>
            ) : null}
            {needsVoice ? <p className="text-sm text-muted-foreground">Escolha uma voz: este modelo não clona.</p> : null}

            {model?.instructions ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel htmlFor="voice-style">Jeito de falar</FieldLabel>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setDraft((current) => ({ ...current, style: NATURAL_SPEECH_STYLE }))}
                      disabled={draft.style === NATURAL_SPEECH_STYLE}
                    >
                      Natural (sugerido)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setDraft((current) => ({ ...current, style: null }))}
                      disabled={!draft.style}
                    >
                      Sem instrução
                    </Button>
                  </div>
                </div>
                <Textarea
                  id="voice-style"
                  rows={3}
                  maxLength={500}
                  value={draft.style ?? ''}
                  placeholder="Ex.: animada e próxima, como quem conta uma novidade para um amigo"
                  onChange={(event) => setDraft((current) => ({ ...current, style: event.target.value || null }))}
                />
                <p className="text-xs text-muted-foreground">
                  Descreva como a voz deve soar: emoção, ritmo, pausas. Use "Ouvir teste" para comparar.
                </p>
              </div>
            ) : model ? (
              <p className="text-xs text-muted-foreground">Este modelo não aceita instruções de jeito de falar.</p>
            ) : null}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => void save()} disabled={!dirty || saving || (draft.provider === 'openrouter' && !draft.model)}>
            {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {dirty ? 'Usar esta voz' : 'Voz em uso'}
          </Button>
          {draft.provider === 'openrouter' ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => void preview()}
              disabled={
                previewing || !draft.model || !routerInfo?.available || Boolean(needsVoice) || cloningWithoutSamples
              }
            >
              {previewing ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : playing ? (
                <Square aria-hidden="true" />
              ) : (
                <Play aria-hidden="true" />
              )}
              {previewing ? 'Gerando teste…' : playing ? 'Parar' : 'Ouvir teste'}
            </Button>
          ) : null}
          {draft.provider === 'openrouter' ? (
            <span className="text-xs text-muted-foreground">O teste usa um pouco de crédito e não fica na Biblioteca.</span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
