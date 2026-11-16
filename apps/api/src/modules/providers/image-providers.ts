import fs from 'node:fs'
import path from 'node:path'
import { IMAGE_REFERENCE_MAX_BYTES } from '@saas/contracts'
import type { ImageGenerateInput, ImageGenerateResult, ImageProviderInfo } from '@saas/contracts'
import { assetFilePath, assetsRoot, removeAssetFile, saveAssetBuffer, type Db } from '../../storage'
import { createAsset, getAsset, getAssetFile } from '../assets/repository'

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;'
}

const escapeXml = (value: string) => value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char)

/**
 * Teto do provider de imagem. Orçamento do estúdio: agente 180s + provider 180s = 360s,
 * que é o timeout que o cliente HTTP pede nas chamadas de geração.
 */
const IMAGE_PROVIDER_TIMEOUT_MS = 180_000

export function listProviders(): ImageProviderInfo[] {
  return [
    { id: 'manual', name: 'Manual (SVG gerado localmente)', available: true },
    {
      id: 'openai',
      name: 'OpenAI Images',
      available: Boolean(process.env.OPENAI_API_KEY),
      reason: process.env.OPENAI_API_KEY ? undefined : 'defina OPENAI_API_KEY'
    },
    {
      id: 'openrouter',
      name: 'OpenRouter Images',
      available: Boolean(process.env.OPENROUTER_API_KEY),
      reason: process.env.OPENROUTER_API_KEY ? undefined : 'defina OPENROUTER_API_KEY',
      model: process.env.OPENROUTER_IMAGE_MODEL ?? DEFAULT_OPENROUTER_IMAGE_MODEL
    },
    {
      id: 'gemini',
      name: 'Gemini / Imagen',
      available: Boolean(process.env.GEMINI_API_KEY),
      reason: process.env.GEMINI_API_KEY ? undefined : 'defina GEMINI_API_KEY'
    },
    {
      id: 'comfyui',
      name: 'ComfyUI local',
      available: Boolean(process.env.COMFYUI_URL),
      reason: process.env.COMFYUI_URL ? undefined : 'defina COMFYUI_URL'
    }
  ]
}

function manualSvg(prompt: string, width: number, height: number) {
  const lines = prompt.match(/.{1,42}(\s|$)/g) ?? [prompt]
  const text = lines
    .slice(0, 8)
    .map(
      (line, index) =>
        `<text x="48" y="${120 + index * 54}" font-size="40" fill="#e5e7eb">${escapeXml(line.trim())}</text>`
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#1e293b"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <text x="48" y="64" font-size="24" fill="#94a3b8">PROMPT / STORYBOARD</text>
  ${text}
</svg>`
}

/** Nome do asset gerado: o rótulo legível do chamador ou o prompt truncado. */
function assetName(input: ImageGenerateInput): string {
  return (input.name?.trim() || input.prompt).slice(0, 80) || 'Imagem gerada'
}

function saveGenerated(
  db: Db,
  input: ImageGenerateInput,
  buffer: Buffer,
  mime: string,
  extension: string,
  tags: string[],
  costUsd?: number
): { assetId: string; costUsd?: number } {
  const saved = saveAssetBuffer(buffer, `generated-${Date.now()}.${extension}`)
  try {
    const asset = createAsset(db, {
      contentId: input.contentId ?? null,
      name: assetName(input),
      kind: 'image',
      mime,
      size: saved.size,
      width: input.width ?? null,
      height: input.height ?? null,
      costUsd: costUsd ?? null,
      tags,
      fileName: saved.fileName
    })
    return { assetId: asset.id, ...(asset.costUsd === null ? {} : { costUsd: asset.costUsd }) }
  } catch (error) {
    removeAssetFile(saved.fileName)
    throw error
  }
}

/** Tamanhos suportados pelo gpt-image-1, escolhidos pela proporção pedida. */
function openAiSize(width?: number, height?: number) {
  const ratio = (width ?? 1024) / (height ?? 1024)
  if (ratio > 1.15) return '1536x1024'
  if (ratio < 0.87) return '1024x1536'
  return '1024x1024'
}

/**
 * Modelo de imagem padrão da OpenAI. `gpt-image-1-mini` custa ~US$ 0,011/imagem contra
 * ~US$ 0,042 do `gpt-image-1`; o id é sobrescrevível por `OPENAI_IMAGE_MODEL`.
 */
const DEFAULT_OPENAI_IMAGE_MODEL = 'gpt-image-1-mini'

/**
 * OpenAI direto **não** usa referência visual nesta task: `/images/generations` só aceita texto
 * e a entrada por imagem exigiria `/images/edits` (fora do escopo). `referenceAssetIds` é
 * ignorado aqui e o caminho sem referência continua idêntico ao de antes da feature.
 */
async function openAiImage(db: Db, input: ImageGenerateInput): Promise<ImageGenerateResult> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return { provider: 'openai', status: 'unsupported', message: 'defina OPENAI_API_KEY' }
  }

  try {
    const response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: process.env.OPENAI_IMAGE_MODEL ?? DEFAULT_OPENAI_IMAGE_MODEL,
        prompt: input.prompt,
        size: openAiSize(input.width, input.height),
        n: 1
      }),
      signal: AbortSignal.timeout(IMAGE_PROVIDER_TIMEOUT_MS)
    })

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 240)
      return {
        provider: 'openai',
        status: 'error',
        message: `OpenAI respondeu ${response.status}: ${detail}`
      }
    }

    const body = (await response.json()) as { data?: Array<{ b64_json?: string }> }
    const base64 = body.data?.[0]?.b64_json
    if (!base64) {
      return { provider: 'openai', status: 'error', message: 'OpenAI não retornou b64_json' }
    }

    return {
      provider: 'openai',
      status: 'done',
      ...saveGenerated(
        db,
        input,
        Buffer.from(base64, 'base64'),
        'image/png',
        'png',
        ['generated', 'openai']
      )
    }
  } catch (error) {
    return {
      provider: 'openai',
      status: 'error',
      message: error instanceof Error ? error.message : String(error)
    }
  }
}

/**
 * Modelo de imagem padrão da OpenRouter: `openai/gpt-image-2` (~US$ 0,006–0,0135/imagem no
 * comparativo oficial), sobrescrevível por `OPENROUTER_IMAGE_MODEL`.
 */
const DEFAULT_OPENROUTER_IMAGE_MODEL = 'openai/gpt-image-2'

/** Proporções aceitas pelo parâmetro `aspect_ratio` da OpenRouter. */
const ASPECT_RATIOS = [
  { ratio: 21 / 9, label: '21:9' },
  { ratio: 16 / 9, label: '16:9' },
  { ratio: 3 / 2, label: '3:2' },
  { ratio: 4 / 3, label: '4:3' },
  { ratio: 1, label: '1:1' },
  { ratio: 3 / 4, label: '3:4' },
  { ratio: 2 / 3, label: '2:3' },
  { ratio: 9 / 16, label: '9:16' }
] as const

/** Deriva o `aspect_ratio` pela proporção mais próxima (distância em escala logarítmica). */
function openRouterAspectRatio(width?: number, height?: number): string {
  if (!width || !height) return '1:1'
  const target = Math.log(width / height)
  return ASPECT_RATIOS.reduce((best, item) =>
    Math.abs(Math.log(item.ratio) - target) < Math.abs(Math.log(best.ratio) - target) ? item : best
  ).label
}

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp'
}

function imageExtension(mime: string): string {
  return IMAGE_EXTENSIONS[mime] ?? 'png'
}

/** Resposta da OpenRouter; `usage.cost` fica disponível para a telemetria de custos. */
interface OpenRouterImageResponse {
  data?: Array<{ b64_json?: string; media_type?: string }>
  usage?: { cost?: number }
}

/** Item de `input_references`: a imagem de referência vai como data URL. */
interface OpenRouterImageReference {
  type: 'image_url'
  image_url: { url: string }
}

type ReferencePayload =
  | { status: 'ready'; references: OpenRouterImageReference[] }
  | { status: 'error'; message: string }

/** A mensagem de erro é lida no editor: mostra o limite no mesmo formato da UI. */
const REFERENCE_MAX_LABEL = `${IMAGE_REFERENCE_MAX_BYTES / (1024 * 1024)} MB`

/**
 * Monta `input_references` a partir dos assets de referência. O caminho vem do storage (nunca
 * do cliente) e mime/tamanho são revalidados aqui — defesa em profundidade: nenhuma chamada de
 * provider é gasta com arquivo inválido. Sem referências a lista fica vazia e o payload continua
 * exatamente o de antes da feature.
 */
function openRouterReferences(db: Db, referenceAssetIds?: string[]): ReferencePayload {
  const references: OpenRouterImageReference[] = []
  const root = path.resolve(assetsRoot())

  for (const raw of referenceAssetIds ?? []) {
    const assetId = raw.trim()
    if (!assetId) continue

    const asset = getAsset(db, assetId)
    if (!asset.mime.startsWith('image/')) {
      return {
        status: 'error',
        message: `referência precisa ser uma imagem (recebido ${asset.mime}): ${asset.name}`
      }
    }
    if (asset.size > IMAGE_REFERENCE_MAX_BYTES) {
      return { status: 'error', message: `referência acima de ${REFERENCE_MAX_LABEL}: ${asset.name}` }
    }

    const file = path.resolve(assetFilePath(getAssetFile(db, assetId)))
    if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
      return { status: 'error', message: `referência fora do diretório de assets: ${asset.name}` }
    }

    let buffer: Buffer
    try {
      buffer = fs.readFileSync(file)
    } catch {
      return { status: 'error', message: `arquivo da referência não encontrado: ${asset.name}` }
    }
    if (buffer.length > IMAGE_REFERENCE_MAX_BYTES) {
      return { status: 'error', message: `referência acima de ${REFERENCE_MAX_LABEL}: ${asset.name}` }
    }

    references.push({
      type: 'image_url',
      image_url: { url: `data:${asset.mime};base64,${buffer.toString('base64')}` }
    })
  }

  return { status: 'ready', references }
}

async function openRouterImage(db: Db, input: ImageGenerateInput): Promise<ImageGenerateResult> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    return { provider: 'openrouter', status: 'unsupported', message: 'defina OPENROUTER_API_KEY' }
  }

  const reference = openRouterReferences(db, input.referenceAssetIds)
  if (reference.status === 'error') {
    return { provider: 'openrouter', status: 'error', message: reference.message }
  }

  try {
    const response = await fetch('https://openrouter.ai/api/v1/images', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_IMAGE_MODEL ?? DEFAULT_OPENROUTER_IMAGE_MODEL,
        prompt: input.prompt,
        aspect_ratio: openRouterAspectRatio(input.width, input.height),
        ...(reference.references.length > 0 ? { input_references: reference.references } : {})
      }),
      signal: AbortSignal.timeout(IMAGE_PROVIDER_TIMEOUT_MS)
    })

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 240)
      return {
        provider: 'openrouter',
        status: 'error',
        message: `OpenRouter respondeu ${response.status}: ${detail}`
      }
    }

    const body = (await response.json()) as OpenRouterImageResponse
    const image = body.data?.[0]
    if (!image?.b64_json) {
      return { provider: 'openrouter', status: 'error', message: 'OpenRouter não retornou b64_json' }
    }

    const mime = image.media_type ?? 'image/png'
    const reportedCost = body.usage?.cost
    const costUsd =
      typeof reportedCost === 'number' && Number.isFinite(reportedCost) && reportedCost >= 0
        ? reportedCost
        : undefined
    return {
      provider: 'openrouter',
      status: 'done',
      ...saveGenerated(
        db,
        input,
        Buffer.from(image.b64_json, 'base64'),
        mime,
        imageExtension(mime),
        ['generated', 'openrouter'],
        costUsd
      )
    }
  } catch (error) {
    return {
      provider: 'openrouter',
      status: 'error',
      message: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function generateImage(db: Db, input: ImageGenerateInput): Promise<ImageGenerateResult> {
  const provider = listProviders().find((item) => item.id === input.provider)
  if (!provider) {
    return { provider: input.provider, status: 'error', message: `provider desconhecido: ${input.provider}` }
  }

  if (input.provider === 'manual') {
    // `manual` ignora `referenceAssetIds` (comportamento atual): o SVG local só desenha o prompt.
    const width = input.width ?? 1080
    const height = input.height ?? 1920
    return {
      provider: 'manual',
      status: 'done',
      ...saveGenerated(
        db,
        input,
        Buffer.from(manualSvg(input.prompt, width, height)),
        'image/svg+xml',
        'svg',
        ['generated', 'manual']
      )
    }
  }

  if (!provider.available) {
    return {
      provider: input.provider,
      status: 'unsupported',
      message: provider.reason ?? 'provider não configurado'
    }
  }

  if (input.provider === 'openai') return openAiImage(db, input)
  if (input.provider === 'openrouter') return openRouterImage(db, input)

  return {
    provider: input.provider,
    status: 'unsupported',
    message: `${provider.name} está configurado, mas a integração ainda não foi implementada`
  }
}
