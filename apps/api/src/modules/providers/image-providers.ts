import type { ImageGenerateInput, ImageGenerateResult, ImageProviderInfo } from '@saas/contracts'
import type { Db } from '../../storage'
import { saveAssetBuffer } from '../../storage'
import { createAsset } from '../assets/repository'

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;'
}

const escapeXml = (value: string) => value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char)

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
    .map((line, index) => `<text x="48" y="${120 + index * 54}" font-size="40" fill="#e5e7eb">${escapeXml(line.trim())}</text>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#1e293b"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <text x="48" y="64" font-size="24" fill="#94a3b8">PROMPT / STORYBOARD</text>
  ${text}
</svg>`
}

export function generateImage(db: Db, input: ImageGenerateInput): ImageGenerateResult {
  const provider = listProviders().find((item) => item.id === input.provider)
  if (!provider) {
    return { provider: input.provider, status: 'error', message: `provider desconhecido: ${input.provider}` }
  }

  if (input.provider === 'manual') {
    const width = input.width ?? 1080
    const height = input.height ?? 1920
    const svg = manualSvg(input.prompt, width, height)
    const saved = saveAssetBuffer(Buffer.from(svg), `generated-${Date.now()}.svg`)
    const asset = createAsset(db, {
      contentId: input.contentId ?? null,
      name: input.prompt.slice(0, 60) || 'Imagem gerada',
      kind: 'image',
      mime: 'image/svg+xml',
      size: saved.size,
      tags: ['generated', 'manual'],
      fileName: saved.fileName
    })
    return { provider: 'manual', status: 'done', assetId: asset.id }
  }

  if (!provider.available) {
    return {
      provider: input.provider,
      status: 'unsupported',
      message: provider.reason ?? 'provider não configurado'
    }
  }

  return {
    provider: input.provider,
    status: 'unsupported',
    message: 'provider configurado, mas a integração ainda não foi implementada (stub)'
  }
}
