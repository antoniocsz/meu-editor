'use client'

import { useParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Loader2, Sparkles, Wand2, XIcon } from 'lucide-react'
import {
  AGENT_MODELS,
  IMAGE_REFERENCE_MAX_BYTES,
  THUMBNAIL_FEEDBACK_MAX_CHARS,
  THUMBNAIL_FONT_FAMILIES,
  THUMBNAIL_FONT_FAMILY_LABELS,
  THUMBNAIL_FONT_WEIGHTS,
  THUMBNAIL_HEIGHT,
  THUMBNAIL_PROMPT_MAX_CHARS,
  THUMBNAIL_TEXT_ALIGNS,
  THUMBNAIL_TEXT_DEFAULTS,
  THUMBNAIL_TEXT_POSITIONS,
  THUMBNAIL_WIDTH
} from '@saas/contracts'
import type {
  AgentModel,
  Asset,
  ImageProviderId,
  ImageProviderInfo,
  Thumbnail,
  ThumbnailArtInput,
  ThumbnailArtResult,
  ThumbnailConfig,
  ThumbnailFontFamily,
  ThumbnailFontWeight,
  ThumbnailPromptResult,
  ThumbnailTextAlign,
  ThumbnailTextPosition
} from '@saas/contracts'
import { ContentFlow } from '@/components/content-flow'
import { FieldLabel } from '@/components/field-hint'
import { api, errorMessage } from '@/lib/api'
import { ThumbnailCanvas } from '@/components/canvas/thumbnail-canvas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldAction } from '@/components/ui/field'
import { FileInput } from '@/components/ui/file-input'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const DEFAULT_CONFIG: ThumbnailConfig = {
  backgroundColor: '#111827',
  title: 'Seu título aqui',
  subtitle: 'Subtítulo de apoio',
  titleColor: '#ffffff',
  subtitleColor: '#e5e7eb',
  titleSize: 84,
  subtitleSize: 40,
  overlay: 0.25
}

/** Rótulos dos selects; a ordem acompanha `THUMBNAIL_TEXT_ALIGNS`/`THUMBNAIL_TEXT_POSITIONS`. */
const TEXT_ALIGN_LABELS: Record<ThumbnailTextAlign, string> = {
  left: 'Esquerda',
  center: 'Centro'
}

const TEXT_POSITION_LABELS: Record<ThumbnailTextPosition, string> = {
  top: 'Topo',
  center: 'Meio',
  bottom: 'Base'
}

/** Contador só entra em cena quando o prompt se aproxima do teto do contrato. */
const PROMPT_COUNTER_THRESHOLD = THUMBNAIL_PROMPT_MAX_CHARS * 0.8

/** Mesmo teto da API; arredondado para a mensagem de erro não mostrar fração. */
const REFERENCE_MAX_MB = Math.round(IMAGE_REFERENCE_MAX_BYTES / (1024 * 1024))

/** Opções dos selects derivadas das constantes do contrato: rótulo e ordem vêm de lá. */
const FONT_FAMILY_OPTIONS = THUMBNAIL_FONT_FAMILIES.map((family) => ({
  value: family,
  label: THUMBNAIL_FONT_FAMILY_LABELS[family]
}))

const FONT_WEIGHT_OPTIONS = THUMBNAIL_FONT_WEIGHTS.map((weight) => ({
  value: String(weight),
  label: String(weight)
}))

const TEXT_ALIGN_OPTIONS = THUMBNAIL_TEXT_ALIGNS.map((value) => ({
  value,
  label: TEXT_ALIGN_LABELS[value]
}))

const TEXT_POSITION_OPTIONS = THUMBNAIL_TEXT_POSITIONS.map((value) => ({
  value,
  label: TEXT_POSITION_LABELS[value]
}))

/** Trecho ` (US$ 0,013)` da mensagem de sucesso; vazio quando o provider não informa custo. */
function costNote(costUsd: number | undefined) {
  if (costUsd === undefined || !Number.isFinite(costUsd)) return ''
  return ` (US$ ${costUsd.toFixed(3).replace('.', ',')})`
}

/**
 * Campo numérico vazio vira `NaN`/`0` e o PATCH recusaria o config inteiro; ao sair do
 * campo a entrelinha volta para a faixa aceita pelo contrato (0.8–2).
 */
function clampLineHeight(value: number | undefined) {
  const fallback = THUMBNAIL_TEXT_DEFAULTS.lineHeight
  if (value === undefined || !Number.isFinite(value)) return fallback
  return Math.min(2, Math.max(0.8, value))
}

export default function ThumbnailsPage() {
  const params = useParams<{ id: string }>()
  const contentId = params.id
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const [config, setConfig] = useState<ThumbnailConfig>(DEFAULT_CONFIG)
  const [images, setImages] = useState<Asset[]>([])
  const [thumbnails, setThumbnails] = useState<Thumbnail[]>([])
  const [name, setName] = useState('Thumbnail')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [providers, setProviders] = useState<ImageProviderInfo[]>([
    { id: 'manual', name: 'Manual (SVG gerado localmente)', available: true }
  ])
  const [provider, setProvider] = useState<ImageProviderId>('manual')
  const [model, setModel] = useState<AgentModel>('glm-5.3-flash')
  const [idea, setIdea] = useState('')
  const [prompt, setPrompt] = useState('')
  const [feedback, setFeedback] = useState('')
  const [generatingArt, setGeneratingArt] = useState(false)
  const [generatingFromPrompt, setGeneratingFromPrompt] = useState(false)
  const [refiningPrompt, setRefiningPrompt] = useState(false)
  const [referenceAssetId, setReferenceAssetId] = useState<string | null>(null)
  const [uploadingReference, setUploadingReference] = useState(false)
  // Remonta o `FileInput` depois do upload: o nome do arquivo enviado não fica no seletor.
  const [referenceUploadKey, setReferenceUploadKey] = useState(0)

  const load = useCallback(async () => {
    const [assets, list] = await Promise.all([
      api.get<Asset[]>('/api/assets?kind=image'),
      api.get<Thumbnail[]>(`/api/contents/${contentId}/thumbnails`)
    ])
    setImages(assets)
    setThumbnails(list)
  }, [contentId])

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)))
    api
      .get<ImageProviderInfo[]>('/api/image-providers')
      .then((items) => {
        setProviders(items)
        const firstAvailable = items.find((item) => item.available)
        if (firstAvailable) setProvider(firstAvailable.id)
      })
      .catch(() => {})
  }, [load])

  const backgroundUrl = config.backgroundAssetId
    ? `/api/assets/${config.backgroundAssetId}/file`
    : null

  // Campos novos podem faltar em variações salvas antes da tipografia: os controles
  // mostram exatamente os defaults que o canvas aplica.
  const fontFamily = config.fontFamily ?? THUMBNAIL_TEXT_DEFAULTS.fontFamily
  const fontWeight = config.fontWeight ?? THUMBNAIL_TEXT_DEFAULTS.fontWeight
  const uppercase = config.uppercase ?? THUMBNAIL_TEXT_DEFAULTS.uppercase
  const align = config.align ?? THUMBNAIL_TEXT_DEFAULTS.align
  const verticalAlign = config.verticalAlign ?? THUMBNAIL_TEXT_DEFAULTS.verticalAlign
  const lineHeight = config.lineHeight ?? THUMBNAIL_TEXT_DEFAULTS.lineHeight
  const shadow = config.shadow ?? THUMBNAIL_TEXT_DEFAULTS.shadow
  const stroke = config.stroke ?? null
  const hasStroke = stroke !== null && stroke.width > 0
  const promptNearLimit = prompt.length >= PROMPT_COUNTER_THRESHOLD
  // O que aparece na prévia é o que vai no payload: referência exige o asset na lista.
  const referenceAsset = images.find((image) => image.id === referenceAssetId) ?? null

  /**
   * Envia a imagem como asset do conteúdo e já a seleciona como referência. A validação local
   * espelha as guardas da API (mime e teto de 5 MB) para recusar sem gastar upload.
   */
  const uploadReference = async (file: File | null) => {
    if (!file) return
    setError(null)
    setMessage(null)
    // O seletor é uma ação pontual: limpa o nome assim que o arquivo é escolhido (a prévia
    // mostra o asset). Assim um arquivo recusado também não fica preso no gatilho.
    setReferenceUploadKey((key) => key + 1)

    if (!file.type.startsWith('image/')) {
      setError(
        `A referência precisa ser uma imagem (recebido ${file.type || 'tipo desconhecido'}). ` +
          'Envie PNG, JPEG, WebP, GIF ou AVIF.'
      )
      return
    }
    if (file.size > IMAGE_REFERENCE_MAX_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1).replace('.', ',')
      setError(
        `Referência acima de ${REFERENCE_MAX_MB} MB (${sizeMb} MB): envie uma imagem menor. ` +
          'O arquivo vai inteiro no pedido, sem recompressão.'
      )
      return
    }

    setUploadingReference(true)
    try {
      const data = new FormData()
      data.append('file', file)
      data.append('contentId', contentId)
      data.append('name', file.name)
      const asset = await api.upload<Asset>('/api/assets', data)
      await load()
      setReferenceAssetId(asset.id)
      setMessage(`Imagem "${asset.name}" enviada e definida como referência.`)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setUploadingReference(false)
    }
  }

  const save = async () => {
    setError(null)
    setMessage(null)
    try {
      await api.post(`/api/contents/${contentId}/thumbnails`, { name, config })
      setMessage('variação salva')
      await load()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const exportPng = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    setError(null)
    setMessage(null)
    canvas.toBlob(async (blob) => {
      if (!blob) {
        setError('falha ao gerar PNG')
        return
      }
      try {
        const data = new FormData()
        data.append('file', new File([blob], 'thumbnail.png', { type: 'image/png' }))
        data.append('kind', 'thumbnail')
        data.append('contentId', contentId)
        data.append('name', name)
        data.append('tags', 'thumbnail')
        const response = await fetch('/api/assets', { method: 'POST', body: data })
        if (!response.ok) throw new Error(await response.text())
        const asset = (await response.json()) as Asset
        setMessage(`PNG exportado como asset ${asset.name}`)
        await load()
      } catch (err) {
        setError(errorMessage(err))
      }
    }, 'image/png')
  }

  const generateArt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setMessage(null)
    setGeneratingArt(true)
    try {
      const payload: ThumbnailArtInput = {
        provider,
        model,
        width: THUMBNAIL_WIDTH,
        height: THUMBNAIL_HEIGHT
      }
      if (idea.trim()) payload.idea = idea.trim()
      if (referenceAsset) payload.referenceAssetId = referenceAsset.id

      const result = await api.post<ThumbnailArtResult>(
        `/api/contents/${contentId}/thumbnails/art`,
        payload,
        // Agente (180s) + provider de imagem (180s): pior caso de 360s.
        { timeoutMs: 360_000 }
      )

      const assetId = result.assetId
      if (result.status === 'done' && assetId) {
        setConfig((current) => ({ ...current, backgroundAssetId: assetId }))
        if (result.prompt) setPrompt(result.prompt)
        setIdea('')
        setMessage(
          `Arte gerada e aplicada como fundo${costNote(result.costUsd)}. Ajuste o texto e salve a variação.`
        )
        await load()
      } else {
        setError(result.message ?? 'não foi possível gerar a arte')
        if (result.prompt) setPrompt(result.prompt)
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setGeneratingArt(false)
    }
  }

  /** Prompt explícito: o `/art` pula o agente e manda o textarea direto ao provider. */
  const generateFromPrompt = async () => {
    const trimmedPrompt = prompt.trim()
    if (!trimmedPrompt) return
    setError(null)
    setMessage(null)
    setGeneratingFromPrompt(true)
    try {
      const result = await api.post<ThumbnailArtResult>(
        `/api/contents/${contentId}/thumbnails/art`,
        {
          provider,
          model,
          width: THUMBNAIL_WIDTH,
          height: THUMBNAIL_HEIGHT,
          prompt: trimmedPrompt,
          ...(referenceAsset ? { referenceAssetId: referenceAsset.id } : {})
        } satisfies ThumbnailArtInput,
        // Provider de imagem (180s) + folga do upload: mesmo teto das gerações.
        { timeoutMs: 360_000 }
      )

      const assetId = result.assetId
      if (result.status === 'done' && assetId) {
        setConfig((current) => ({ ...current, backgroundAssetId: assetId }))
        setMessage(
          `Imagem gerada do seu prompt e aplicada como fundo${costNote(result.costUsd)}. Ajuste o texto e salve a variação.`
        )
        await load()
      } else {
        setError(result.message ?? 'não foi possível gerar a imagem')
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setGeneratingFromPrompt(false)
    }
  }

  /** Refina o prompt atual: o agente revisa o texto, não gera imagem nem cobra o provider. */
  const refinePrompt = async () => {
    const trimmedPrompt = prompt.trim()
    const trimmedFeedback = feedback.trim()
    if (!trimmedPrompt || !trimmedFeedback) return
    setError(null)
    setMessage(null)
    setRefiningPrompt(true)
    try {
      const result = await api.post<ThumbnailPromptResult>(
        `/api/contents/${contentId}/thumbnails/art/prompt`,
        {
          prompt: trimmedPrompt,
          feedback: trimmedFeedback,
          model,
          ...(referenceAsset ? { referenceAssetId: referenceAsset.id } : {})
        },
        { timeoutMs: 360_000 }
      )
      setPrompt(result.prompt)
      setFeedback('')
      setMessage(
        'Prompt revisado no editor. Refinar não gera imagem: use “Gerar imagem com este prompt” quando o texto estiver bom.'
      )
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setRefiningPrompt(false)
    }
  }

  const loadThumbnail = (thumbnail: Thumbnail) => {
    setConfig(thumbnail.config)
    setName(thumbnail.name)
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Thumbnail</h1>
          <p className="text-sm text-muted-foreground">
            Editor {THUMBNAIL_WIDTH}×{THUMBNAIL_HEIGHT} · export PNG
          </p>
        </div>
        <Badge variant="outline">{thumbnails.length} variações</Badge>
      </header>

      <ContentFlow
        contentId={contentId}
        current="thumbnail"
        detail={`${thumbnails.length} variação(ões)`}
      />

      {error ? (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
        >
          <div className="space-y-1">
            <p className="font-medium text-destructive">Não foi possível concluir</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}
      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {message}
      </p>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-base">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            Gerar arte com agente
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            O agente <code>art-director</code> escreve o prompt visual e o provider gera a imagem de
            fundo. Depois ajuste título/subtítulo e salve a variação.
          </p>
          <form
            className="grid gap-3 md:grid-cols-[minmax(0,1fr)_13rem_9.5rem_auto]"
            onSubmit={generateArt}
          >
            <Field
              htmlFor="art-idea"
              label="Ideia / briefing"
              hint="Briefing opcional: clima, cores, elemento principal. Sem ele, o agente usa o título do conteúdo."
            >
              <Input
                id="art-idea"
                value={idea}
                onChange={(event) => setIdea(event.target.value)}
                placeholder="Ex.: fundo escuro, personagem à direita"
              />
            </Field>
            <Field
              htmlFor="art-provider"
              label="Provider"
              hint="manual gera SVG local; OpenAI exige OPENAI_API_KEY configurada."
            >
              <Select
                value={provider}
                onValueChange={(value) => value && setProvider(value as ImageProviderId)}
                items={providers.map((item) => ({ value: item.id, label: item.name }))}
              >
                <SelectTrigger id="art-provider" className="w-full min-w-0">
                  {/* O trigger força flex no value e anula o line-clamp;
                      block! devolve o truncamento com reticências. */}
                  <SelectValue className="block! min-w-0 truncate" />
                </SelectTrigger>
                <SelectContent>
                  {providers.map((item) => (
                    <SelectItem key={item.id} value={item.id} disabled={!item.available}>
                      {item.name}
                      {item.available ? '' : ' (não configurado)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              htmlFor="art-model"
              label="Modelo"
              hint="Modelo do agente que escreve o prompt visual."
            >
              <Select
                value={model}
                onValueChange={(value) => value && setModel(value as AgentModel)}
                items={Object.keys(AGENT_MODELS).map((item) => ({ value: item, label: item }))}
              >
                <SelectTrigger id="art-model" className="w-full min-w-0">
                  <SelectValue className="block! min-w-0 truncate" />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(AGENT_MODELS).map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <FieldAction>
              <Button type="submit" disabled={generatingArt || uploadingReference}>
                {generatingArt ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="size-4" aria-hidden="true" />
                )}
                {generatingArt ? 'Gerando arte…' : 'Gerar arte'}
              </Button>
            </FieldAction>
          </form>

          <div className="space-y-3 border-t pt-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                Imagem de referência (opcional)
              </p>
              <p className="text-xs text-muted-foreground">
                A referência vale para os três fluxos desta página: gerar arte, gerar com o prompt
                e refinar.
              </p>
            </div>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <Field
                htmlFor="art-reference"
                label="Da biblioteca"
                hint="Imagens já enviadas neste estúdio. “Nenhuma” envia o pedido sem referência."
              >
                <Select
                  value={referenceAssetId ?? 'none'}
                  onValueChange={(value) =>
                    value && setReferenceAssetId(value === 'none' ? null : value)
                  }
                  items={[
                    { value: 'none', label: 'Nenhuma' },
                    ...images.map((image) => ({ value: image.id, label: image.name }))
                  ]}
                >
                  <SelectTrigger id="art-reference" className="w-full min-w-0">
                    <SelectValue className="block! min-w-0 truncate" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhuma</SelectItem>
                    {images.map((image) => (
                      <SelectItem key={image.id} value={image.id}>
                        {image.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field
                htmlFor="art-reference-file"
                label="Enviar nova"
                hint={`Vira asset deste conteúdo. Imagem até ${REFERENCE_MAX_MB} MB.`}
              >
                <FileInput
                  key={referenceUploadKey}
                  id="art-reference-file"
                  name="reference"
                  accept="image/*"
                  disabled={uploadingReference}
                  onFileChange={(file) => void uploadReference(file)}
                />
              </Field>
            </div>
            {uploadingReference ? (
              <p
                aria-live="polite"
                className="flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Enviando imagem de referência…
              </p>
            ) : null}
            {referenceAsset ? (
              <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border p-2">
                <img
                  src={`/api/assets/${referenceAsset.id}/file`}
                  alt={`Prévia da referência ${referenceAsset.name}`}
                  width={64}
                  height={64}
                  decoding="async"
                  className="size-16 shrink-0 rounded-md border object-cover"
                />
                <p className="min-w-0 flex-1 truncate text-sm">{referenceAsset.name}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                  disabled={uploadingReference}
                  onClick={() => setReferenceAssetId(null)}
                >
                  <XIcon className="size-4" aria-hidden="true" />
                  Remover referência
                </Button>
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Para o agente <strong className="font-medium">analisar</strong> a imagem, escolha um
              modelo multimodal (<code>mimo-v2.6-flash</code>). A geração apenas tenta preservar a
              referência — o provider <code>manual</code> desenha um SVG local e ignora a imagem.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-base">
            <Wand2 className="size-4 text-primary" aria-hidden="true" />
            Prompt visual
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Este é o texto enviado ao provider de imagem. Edite livremente: “Gerar imagem com este
            prompt” usa exatamente o que está abaixo, sem passar pelo agente.
          </p>
          <Field
            htmlFor="art-prompt"
            label="Prompt enviado ao provider"
            hint="Descreva a cena em inglês, sem texto na imagem: título e subtítulo são desenhados depois no canvas."
          >
            <Textarea
              id="art-prompt"
              rows={5}
              className="min-h-28"
              value={prompt}
              maxLength={THUMBNAIL_PROMPT_MAX_CHARS}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Ex.: dark studio background, subject on the right, cold blue rim light, no text, no letters, no watermark"
            />
          </Field>
          {promptNearLimit ? (
            <p
              className={
                prompt.length >= THUMBNAIL_PROMPT_MAX_CHARS * 0.95
                  ? 'text-xs text-destructive'
                  : 'text-xs text-muted-foreground'
              }
            >
              {prompt.length} de {THUMBNAIL_PROMPT_MAX_CHARS} caracteres
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={generateFromPrompt}
              disabled={
                !prompt.trim() || generatingFromPrompt || refiningPrompt || uploadingReference
              }
              aria-busy={generatingFromPrompt}
            >
              {generatingFromPrompt ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="size-4" aria-hidden="true" />
              )}
              {generatingFromPrompt ? 'Gerando imagem…' : 'Gerar imagem com este prompt'}
            </Button>
            <span className="text-xs text-muted-foreground">
              Pula o agente e aplica a imagem como fundo.
            </span>
          </div>

          <div className="space-y-2 border-t pt-3">
            <Field
              htmlFor="art-feedback"
              label="Feedback para refinar"
              hint="Curto e direto: “mais escuro”, “personagem à direita”, “menos névoa”. O agente reescreve o prompt preservando o resto."
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="art-feedback"
                  className="sm:flex-1"
                  value={feedback}
                  maxLength={THUMBNAIL_FEEDBACK_MAX_CHARS}
                  onChange={(event) => setFeedback(event.target.value)}
                  placeholder="Ex.: personagem à direita, mais contraste"
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    void refinePrompt()
                  }}
                />
                <Button
                  variant="outline"
                  className="sm:shrink-0"
                  onClick={refinePrompt}
                  disabled={
                    !prompt.trim() ||
                    !feedback.trim() ||
                    refiningPrompt ||
                    generatingFromPrompt ||
                    uploadingReference
                  }
                  aria-busy={refiningPrompt}
                >
                  {refiningPrompt ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 className="size-4" aria-hidden="true" />
                  )}
                  {refiningPrompt ? 'Refinando…' : 'Refinar prompt'}
                </Button>
              </div>
            </Field>
            <p className="text-xs text-muted-foreground">
              Refinar não gera imagem: o agente só revisa o texto acima. O provider é cobrado apenas
              ao gerar a imagem.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardContent className="space-y-3 pt-6">
            <ThumbnailCanvas config={config} backgroundUrl={backgroundUrl} canvasRef={canvasRef} />
            <div className="flex flex-wrap gap-2">
              <Button onClick={save}>Salvar variação</Button>
              <Button variant="outline" onClick={exportPng}>
                Exportar PNG
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Configuração</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-name" hint="Como essa variação aparece na lista de thumbnails salvas.">Nome da variação</FieldLabel>
              <Input id="thumb-name" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-bg-asset" hint="Imagem que preenche o fundo; sem ela, usa a cor sólida.">Imagem de fundo</FieldLabel>
              <Select
                value={config.backgroundAssetId ?? 'none'}
                onValueChange={(value) =>
                  setConfig({ ...config, backgroundAssetId: value === 'none' ? null : value })
                }
                items={[
                  { value: 'none', label: 'Cor sólida' },
                  ...images.map((image) => ({ value: image.id, label: image.name }))
                ]}
              >
                <SelectTrigger id="thumb-bg-asset">
                  <SelectValue placeholder="Cor sólida" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Cor sólida</SelectItem>
                  {images.map((image) => (
                    <SelectItem key={image.id} value={image.id}>
                      {image.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-bg" hint="Usada quando não há imagem de fundo.">Cor de fundo</FieldLabel>
              <Input
                id="thumb-bg"
                type="color"
                value={config.backgroundColor ?? '#111827'}
                onChange={(event) => setConfig({ ...config, backgroundColor: event.target.value })}
              />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-title" hint="Texto principal, quebrado em até 3 linhas.">Título</FieldLabel>
              <Textarea
                id="thumb-title"
                rows={2}
                value={config.title ?? ''}
                onChange={(event) => setConfig({ ...config, title: event.target.value })}
              />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-subtitle" hint="Texto de apoio, em até 2 linhas.">Subtítulo</FieldLabel>
              <Textarea
                id="thumb-subtitle"
                rows={2}
                value={config.subtitle ?? ''}
                onChange={(event) => setConfig({ ...config, subtitle: event.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <FieldLabel htmlFor="thumb-title-size" hint="Tamanho da fonte do título em pixels.">Título (px)</FieldLabel>
                <Input
                  id="thumb-title-size"
                  type="number"
                  min={8}
                  max={200}
                  value={config.titleSize ?? 84}
                  onChange={(event) => setConfig({ ...config, titleSize: Number(event.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="thumb-sub-size" hint="Tamanho da fonte do subtítulo em pixels.">Subtítulo (px)</FieldLabel>
                <Input
                  id="thumb-sub-size"
                  type="number"
                  min={8}
                  max={160}
                  value={config.subtitleSize ?? 40}
                  onChange={(event) => setConfig({ ...config, subtitleSize: Number(event.target.value) })}
                />
              </div>
            </div>

            <div className="space-y-2 border-t pt-3">
              <p className="text-xs font-medium text-muted-foreground">Tipografia</p>
              <div className="space-y-1">
                <FieldLabel htmlFor="thumb-font-family" hint="Fonte do título e do subtítulo; o PNG exporta com a mesma fonte da prévia.">Família</FieldLabel>
                <Select
                  value={fontFamily}
                  onValueChange={(value) =>
                    value && setConfig({ ...config, fontFamily: value as ThumbnailFontFamily })
                  }
                  items={FONT_FAMILY_OPTIONS}
                >
                  <SelectTrigger id="thumb-font-family" className="w-full min-w-0">
                    <SelectValue className="block! min-w-0 truncate" />
                  </SelectTrigger>
                  <SelectContent>
                    {FONT_FAMILY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <FieldLabel htmlFor="thumb-font-weight" hint="Bebas Neue, Anton e Archivo Black só têm o peso 400: nelas o canvas mantém 400.">Peso</FieldLabel>
                  <Select
                    value={String(fontWeight)}
                    onValueChange={(value) =>
                      value &&
                      setConfig({ ...config, fontWeight: Number(value) as ThumbnailFontWeight })
                    }
                    items={FONT_WEIGHT_OPTIONS}
                  >
                    <SelectTrigger id="thumb-font-weight" className="w-full min-w-0">
                      <SelectValue className="block! min-w-0 truncate" />
                    </SelectTrigger>
                    <SelectContent>
                      {FONT_WEIGHT_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="thumb-line-height" hint="Multiplicador da altura da linha: 1.05 é o padrão; abaixo disso as linhas se aproximam.">Entrelinha</FieldLabel>
                  <Input
                    id="thumb-line-height"
                    type="number"
                    step={0.05}
                    min={0.8}
                    max={2}
                    value={lineHeight}
                    onChange={(event) => {
                      const next = Number(event.target.value)
                      if (Number.isFinite(next)) setConfig({ ...config, lineHeight: next })
                    }}
                    onBlur={() =>
                      setConfig((current) => ({
                        ...current,
                        lineHeight: clampLineHeight(current.lineHeight)
                      }))
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <FieldLabel htmlFor="thumb-align" hint="Alinhamento horizontal do bloco de texto no canvas.">Alinhamento</FieldLabel>
                  <Select
                    value={align}
                    onValueChange={(value) =>
                      value && setConfig({ ...config, align: value as ThumbnailTextAlign })
                    }
                    items={TEXT_ALIGN_OPTIONS}
                  >
                    <SelectTrigger id="thumb-align" className="w-full min-w-0">
                      <SelectValue className="block! min-w-0 truncate" />
                    </SelectTrigger>
                    <SelectContent>
                      {TEXT_ALIGN_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="thumb-vertical-align" hint="Posição vertical do bloco de texto: topo, meio ou base do canvas.">Posição</FieldLabel>
                  <Select
                    value={verticalAlign}
                    onValueChange={(value) =>
                      value &&
                      setConfig({ ...config, verticalAlign: value as ThumbnailTextPosition })
                    }
                    items={TEXT_POSITION_OPTIONS}
                  >
                    <SelectTrigger id="thumb-vertical-align" className="w-full min-w-0">
                      <SelectValue className="block! min-w-0 truncate" />
                    </SelectTrigger>
                    <SelectContent>
                      {TEXT_POSITION_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="flex min-h-11 items-center gap-2 sm:min-h-9">
                  <input
                    id="thumb-uppercase"
                    type="checkbox"
                    checked={uppercase}
                    onChange={(event) => setConfig({ ...config, uppercase: event.target.checked })}
                    className="size-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <FieldLabel htmlFor="thumb-uppercase" hint="Desenha título e subtítulo em MAIÚSCULAS, sem alterar o texto digitado.">Caixa alta</FieldLabel>
                </div>
                <div className="flex min-h-11 items-center gap-2 sm:min-h-9">
                  <input
                    id="thumb-shadow"
                    type="checkbox"
                    checked={shadow}
                    onChange={(event) => setConfig({ ...config, shadow: event.target.checked })}
                    className="size-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <FieldLabel htmlFor="thumb-shadow" hint="Sombra suave atrás do texto para separá-lo da imagem de fundo.">Sombra</FieldLabel>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <FieldLabel htmlFor="thumb-stroke-width" hint="Espessura do contorno em pixels; 0 desliga o contorno.">Contorno (px)</FieldLabel>
                  <Input
                    id="thumb-stroke-width"
                    type="number"
                    min={0}
                    max={40}
                    step={1}
                    value={stroke?.width ?? 0}
                    onChange={(event) => {
                      const raw = Number(event.target.value)
                      if (!Number.isFinite(raw)) return
                      const width = Math.min(40, Math.max(0, raw))
                      setConfig({
                        ...config,
                        stroke: width > 0 ? { width, color: stroke?.color ?? '#000000' } : null
                      })
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="thumb-stroke-color" hint="Cor do contorno; só vale com largura maior que 0.">Cor do contorno</FieldLabel>
                  <Input
                    id="thumb-stroke-color"
                    type="color"
                    value={stroke?.color ?? '#000000'}
                    disabled={!hasStroke}
                    onChange={(event) =>
                      setConfig({
                        ...config,
                        stroke: { width: stroke?.width ?? 0, color: event.target.value }
                      })
                    }
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="thumb-overlay" hint="Escurece a imagem para o texto ficar legível. 0 = sem escurecer.">Overlay (0–0.9)</FieldLabel>
              <Input
                id="thumb-overlay"
                type="number"
                step={0.05}
                min={0}
                max={0.9}
                value={config.overlay ?? 0}
                onChange={(event) => setConfig({ ...config, overlay: Number(event.target.value) })}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            Variações salvas
            <Badge variant="secondary">{thumbnails.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {thumbnails.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
              Nenhuma variação salva. Ajuste a configuração e clique em “Salvar variação”.
            </p>
          ) : null}
          {thumbnails.map((thumbnail) => (
            <div key={thumbnail.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
              <span>
                {thumbnail.name}{' '}
                <span className="text-muted-foreground">
                  {thumbnail.width}×{thumbnail.height}
                </span>
              </span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" onClick={() => loadThumbnail(thumbnail)}>
                  Carregar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remover variação ${thumbnail.name}`}
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={async () => {
                    if (!window.confirm(`Remover a variação "${thumbnail.name}"? Essa ação não pode ser desfeita.`)) {
                      return
                    }
                    setError(null)
                    try {
                      await api.delete(`/api/thumbnails/${thumbnail.id}`)
                      await load()
                    } catch (err) {
                      setError(errorMessage(err))
                    }
                  }}
                >
                  Remover
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </main>
  )
}
