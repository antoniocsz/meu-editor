'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, Check, Info, KeyRound, Loader2 } from 'lucide-react'
import type { AgentModel, ImageProviderId, ImageProviderInfo, SpeechProviderInfo } from '@saas/contracts'
import { AGENT_MODELS } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import {
  desktopBridge,
  desktopErrorMessage,
  type DesktopBridge,
  type DesktopSecretName,
  type DesktopSecretsStatus
} from '@/lib/desktop'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

const DEFAULT_MODEL: AgentModel = 'glm-5.3-flash'

const MODELS = Object.keys(AGENT_MODELS) as AgentModel[]

const MODEL_ROLE: Record<AgentModel, string> = {
  'glm-5.3-flash': 'Modelo rápido: texto, roteiro e planejamento.',
  'mimo-v2.6-flash': 'Modelo multimodal: entende imagens, gera insumos visuais e variações.'
}

const IMPLEMENTED: Record<ImageProviderId, boolean> = {
  manual: true,
  openai: true,
  openrouter: true,
  gemini: false,
  comfyui: false
}

const PROVIDER_ENV: Record<ImageProviderId, string | null> = {
  manual: null,
  openai: 'OPENAI_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  gemini: 'GEMINI_API_KEY',
  comfyui: 'COMFYUI_URL'
}

const PROVIDER_NOTE: Record<ImageProviderId, string> = {
  manual: 'Gera uma arte simples no próprio computador a partir do pedido — não precisa de chave.',
  openai: 'Gera imagens com o modelo de imagem da OpenAI. Precisa da chave da OpenAI.',
  openrouter: 'Gera imagens pelo OpenRouter, com o modelo configurado. Precisa da chave do OpenRouter.',
  gemini: 'Integração ainda não construída.',
  comfyui: 'Integração com um ComfyUI local ainda não construída.'
}

/** Chaves que o app desktop guarda; a ordem é a da tela. */
const KEY_FIELDS: {
  name: DesktopSecretName
  /** Serviço que a chave libera: um de imagem ou a voz clonada (ElevenLabs). */
  provider: ImageProviderId | 'elevenlabs'
  label: string
  hint: string
  placeholder: string
}[] = [
  {
    name: 'OPENAI_API_KEY',
    provider: 'openai',
    label: 'OpenAI',
    hint: 'Crie em platform.openai.com › API keys.',
    placeholder: 'sk-…'
  },
  {
    name: 'OPENROUTER_API_KEY',
    provider: 'openrouter',
    label: 'OpenRouter',
    hint: 'Gera imagens e as falas dos avatares (vozes prontas ou a sua voz clonada). Crie em openrouter.ai › Keys.',
    placeholder: 'sk-or-…'
  },
  {
    name: 'ELEVENLABS_API_KEY',
    provider: 'elevenlabs',
    label: 'ElevenLabs',
    hint: 'Clona a voz dos avatares e gera as falas. Crie em elevenlabs.io › Developers › API Keys; clonar voz pede o plano Starter ou acima.',
    placeholder: 'sk_…'
  }
]

const DESKTOP_KEYS = new Set<string>(KEY_FIELDS.map((field) => field.name))

function Pill({ tone, children }: { tone: 'success' | 'muted' | 'info'; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
        tone === 'success' && 'bg-success-soft text-success-foreground',
        tone === 'muted' && 'bg-muted text-muted-foreground',
        tone === 'info' && 'bg-info-soft text-info-foreground'
      )}
    >
      {tone === 'success' ? (
        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
      ) : (
        <span
          className={cn('size-1.5 rounded-full', tone === 'info' ? 'bg-info' : 'bg-subtle-foreground')}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  )
}

function ProvidersSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="h-16 animate-pulse rounded-md bg-muted/60" />
      ))}
    </div>
  )
}

/** Uma linha por chave: estado, campo de senha, salvar/remover (cada ação reinicia a API). */
function KeyRow({
  field,
  configured,
  fromEnv,
  disabled,
  busy,
  onSave,
  onRemove
}: {
  field: (typeof KEY_FIELDS)[number]
  configured: boolean
  /** Sem chave salva aqui, mas o serviço está disponível: veio do `.env`. */
  fromEnv: boolean
  disabled: boolean
  busy: boolean
  onSave: (value: string) => Promise<boolean>
  onRemove: () => void
}) {
  const [value, setValue] = useState('')
  const inputId = `key-${field.name}`

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!value.trim()) return
    if (await onSave(value)) setValue('')
  }

  return (
    <li className="space-y-2 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="font-medium">
          {field.label}
        </label>
        {configured ? (
          <Pill tone="success">Configurada</Pill>
        ) : fromEnv ? (
          <Pill tone="info">Definida no .env</Pill>
        ) : (
          <Pill tone="muted">Não configurada</Pill>
        )}
      </div>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <Input
          id={inputId}
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={configured ? 'Colar uma nova chave para substituir' : field.placeholder}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={disabled}
          aria-describedby={`${inputId}-hint`}
          className="min-w-56 flex-1 font-mono"
        />
        <Button type="submit" disabled={disabled || !value.trim()}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {configured ? 'Substituir' : 'Salvar'}
        </Button>
        {configured ? (
          <Button type="button" variant="destructive" disabled={disabled} onClick={onRemove}>
            Remover
          </Button>
        ) : null}
      </form>
      <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">
        {field.hint}
        {fromEnv ? ' Uma chave salva aqui passa a valer no lugar da do .env.' : ''}
      </p>
    </li>
  )
}

function DesktopKeys({
  bridge,
  providers,
  speechAvailable,
  onChanged
}: {
  bridge: DesktopBridge
  providers: ImageProviderInfo[]
  /** A voz clonada já funciona (chave vinda do `.env`). */
  speechAvailable: boolean
  onChanged: () => Promise<void>
}) {
  const [status, setStatus] = useState<DesktopSecretsStatus | null>(null)
  const [busyKey, setBusyKey] = useState<DesktopSecretName | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    bridge.secrets
      .status()
      .then(setStatus)
      .catch((err) => setError(desktopErrorMessage(err)))
  }, [bridge])

  const run = async (
    name: DesktopSecretName,
    action: () => Promise<DesktopSecretsStatus>,
    done: string
  ): Promise<boolean> => {
    setBusyKey(name)
    setError(null)
    setMessage(null)
    try {
      setStatus(await action())
      await onChanged()
      setMessage(done)
      return true
    } catch (err) {
      setError(desktopErrorMessage(err))
      return false
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />
          Chaves de API
        </CardTitle>
        <CardDescription>
          Ficam guardadas neste computador, criptografadas pelo sistema. Salvar ou remover reinicia
          o serviço local por alguns segundos; o que está aberto em outras telas não se perde.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {status && !status.encryptionAvailable ? (
          <p role="alert" className="flex gap-2 rounded-lg bg-warning-soft p-3 text-sm text-warning-foreground">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            A criptografia do sistema não está disponível neste computador, então as chaves não podem
            ser guardadas aqui. Use o arquivo <code className="font-mono">.env</code> da pasta do app.
          </p>
        ) : null}
        {!status && !error ? <ProvidersSkeleton /> : null}
        {status ? (
          <ul className="divide-y">
            {KEY_FIELDS.map((field) => (
              <KeyRow
                key={field.name}
                field={field}
                configured={status.keys[field.name]}
                fromEnv={
                  !status.keys[field.name] &&
                  (field.provider === 'elevenlabs'
                    ? speechAvailable
                    : providers.some((provider) => provider.id === field.provider && provider.available))
                }
                disabled={busyKey !== null || !status.encryptionAvailable}
                busy={busyKey === field.name}
                onSave={(value) =>
                  run(field.name, () => bridge.secrets.set(field.name, value), `Chave da ${field.label} salva.`)
                }
                onRemove={() => {
                  if (!window.confirm(`Remover a chave da ${field.label}? A geração por ela para de funcionar.`)) {
                    return
                  }
                  void run(field.name, () => bridge.secrets.remove(field.name), `Chave da ${field.label} removida.`)
                }}
              />
            ))}
          </ul>
        ) : null}
        <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
          {busyKey ? 'Salvando e reiniciando o serviço local…' : message}
        </p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

function EnvInstructions() {
  return (
    <p className="flex gap-2 rounded-lg border border-border/70 bg-card/40 p-3 text-sm text-muted-foreground">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        No navegador, as chaves vêm do arquivo <code className="font-mono text-foreground">.env</code> da
        raiz do projeto (ex.: <code className="font-mono text-foreground">OPENAI_API_KEY=…</code>).
        Edite o arquivo e reinicie a API. No app desktop dá para informar as chaves aqui mesmo.
      </span>
    </p>
  )
}

export default function SettingsPage() {
  const [providers, setProviders] = useState<ImageProviderInfo[]>([])
  const [speechAvailable, setSpeechAvailable] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // A ponte só existe no Electron e só depois da hidratação (o HTML do servidor não a conhece).
  const [bridge, setBridge] = useState<DesktopBridge | null>(null)

  useEffect(() => {
    setBridge(desktopBridge())
  }, [])

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      setProviders(await api.get<ImageProviderInfo[]>('/api/image-providers'))
      const speech = await api.get<SpeechProviderInfo[]>('/api/speech/providers').catch(() => [])
      setSpeechAvailable(speech.some((provider) => provider.id === 'elevenlabs' && provider.available))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Chaves dos serviços de imagem e os modelos usados pelos assistentes.
        </p>
      </header>

      {bridge ? <DesktopKeys bridge={bridge} providers={providers} speechAvailable={speechAvailable} onChanged={load} /> : <EnvInstructions />}

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-3 rounded-lg border border-destructive/40 bg-destructive-soft p-3 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium text-destructive">Não foi possível carregar os serviços de imagem</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Tentar de novo
          </Button>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Serviços de imagem</CardTitle>
          <CardDescription>Quem gera as artes de fundo das thumbnails.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading && providers.length === 0 ? (
            <ProvidersSkeleton />
          ) : error && providers.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
              Os serviços não carregaram. Use “Tentar de novo” acima.
            </p>
          ) : (
            <ul className="divide-y">
              {providers.map((provider) => {
                const implemented = IMPLEMENTED[provider.id]
                const env = PROVIDER_ENV[provider.id]
                return (
                  <li
                    key={provider.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <span className="font-medium">{provider.name}</span>
                      <p className="text-sm text-muted-foreground">{PROVIDER_NOTE[provider.id]}</p>
                      {implemented && !provider.available ? (
                        <p className="text-xs text-muted-foreground">
                          {bridge && env && DESKTOP_KEYS.has(env)
                            ? 'Informe a chave em “Chaves de API”, acima.'
                            : env
                              ? <>Defina <code className="font-mono">{env}</code> no <code className="font-mono">.env</code>.</>
                              : provider.reason ?? 'Não configurado.'}
                        </p>
                      ) : null}
                      {provider.model ? (
                        <details className="text-xs text-subtle-foreground">
                          <summary className="cursor-pointer">Detalhes técnicos</summary>
                          <p className="mt-1">
                            Modelo: <code className="font-mono">{provider.model}</code> · id{' '}
                            <code className="font-mono">{provider.id}</code>
                          </p>
                        </details>
                      ) : null}
                    </div>
                    {implemented ? (
                      provider.available ? (
                        <Pill tone="success">Disponível</Pill>
                      ) : (
                        <Pill tone="muted">Indisponível</Pill>
                      )
                    ) : (
                      <Pill tone="info">Em breve</Pill>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Modelos dos assistentes</CardTitle>
          <CardDescription>
            Usados pelos assistentes de roteiro e de arte. O padrão vale quando nenhum é escolhido.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {MODELS.map((model) => (
              <li
                key={model}
                className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm">{MODEL_ROLE[model]}</p>
                  <p className="text-xs text-subtle-foreground">
                    <code className="font-mono">{model}</code> · via{' '}
                    <code className="font-mono">{AGENT_MODELS[model]}</code>
                  </p>
                </div>
                {model === DEFAULT_MODEL ? <Badge variant="secondary">Padrão</Badge> : null}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </main>
  )
}
