'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Info } from 'lucide-react'
import type { AgentModel, ImageProviderId, ImageProviderInfo } from '@saas/contracts'
import { AGENT_MODELS } from '@saas/contracts'
import { api, errorMessage } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'

const DEFAULT_MODEL: AgentModel = 'glm-5.3-flash'

const MODELS = Object.keys(AGENT_MODELS) as AgentModel[]

const MODEL_ROLE: Record<AgentModel, string> = {
  'glm-5.3-flash': 'Copy, roteiro e planejamento.',
  'mimo-v2.6-flash': 'Análise multimodal, insumos visuais e variações.'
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
  manual: 'Gera um SVG local a partir do prompt — não exige chave.',
  openai: 'Geração real via gpt-image-1; exige a chave no servidor.',
  openrouter: 'Geração real via OpenRouter, com o modelo escolhido no servidor; exige a chave.',
  gemini: 'Contrato previsto para GEMINI_API_KEY; a geração ainda não foi implementada.',
  comfyui: 'Contrato previsto para COMFYUI_URL; a geração ainda não foi implementada.'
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

export default function SettingsPage() {
  const [providers, setProviders] = useState<ImageProviderInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      setProviders(await api.get<ImageProviderInfo[]>('/api/image-providers'))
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
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Estado atual dos providers de imagem e dos modelos de agente. Somente leitura na
            v1: nada aqui altera a configuração do servidor.
          </p>
        </div>
        <Badge variant="outline">somente leitura</Badge>
      </header>

      <p className="flex gap-2 rounded-lg border border-border/70 bg-card/40 p-3 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-medium text-foreground">implementado</strong> funciona hoje;{' '}
          <strong className="font-medium text-foreground">previsto</strong> aparece na interface,
          mas a integração ainda não foi construída. Para habilitar um provider implementado,
          defina a variável de ambiente no servidor e reinicie a API.
        </span>
      </p>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium text-destructive">
              Não foi possível carregar os providers
            </p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Tentar de novo
          </Button>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Providers de imagem</CardTitle>
          <CardDescription>
            A disponibilidade vem das variáveis de ambiente lidas pela API.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <ProvidersSkeleton />
          ) : error && providers.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
              Os providers não carregaram. Use “Tentar de novo” acima.
            </p>
          ) : providers.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
              Nenhum provider retornado pela API. Verifique se o servidor está rodando e recarregue
              a página.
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
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{provider.name}</span>
                        <Badge variant="outline" className="font-mono">
                          {provider.id}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{PROVIDER_NOTE[provider.id]}</p>
                      {env ? (
                        <p className="text-xs text-muted-foreground">
                          Variável:{' '}
                          <code className="rounded bg-muted px-1 py-0.5 font-mono">{env}</code>
                        </p>
                      ) : null}
                      {provider.model ? (
                        <p className="text-xs text-muted-foreground">
                          Modelo:{' '}
                          <code className="rounded bg-muted px-1 py-0.5 font-mono">
                            {provider.model}
                          </code>
                        </p>
                      ) : null}
                      {implemented && !provider.available ? (
                        <p className="text-xs text-muted-foreground">
                          Motivo: {provider.reason ?? 'não configurado'}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {implemented ? (
                        <>
                          <Badge variant="secondary">implementado</Badge>
                          <Badge variant="outline">
                            {provider.available ? 'disponível' : 'indisponível'}
                          </Badge>
                        </>
                      ) : (
                        <Badge variant="outline">previsto — integração pendente</Badge>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Modelos de agente</CardTitle>
          <CardDescription>
            Modelo padrão: <span className="font-mono text-foreground">{DEFAULT_MODEL}</span> —
            usado quando nenhum modelo é escolhido.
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
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm">{model}</span>
                    {model === DEFAULT_MODEL ? (
                      <Badge variant="secondary">padrão</Badge>
                    ) : null}
                  </div>
                  <p className="text-sm text-muted-foreground">{MODEL_ROLE[model]}</p>
                  <p className="text-xs text-muted-foreground">
                    Provedor: <span className="font-mono">{AGENT_MODELS[model]}</span>
                  </p>
                </div>
                <Badge variant="outline">implementado</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </main>
  )
}
