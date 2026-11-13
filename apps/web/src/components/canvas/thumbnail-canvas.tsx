'use client'

import { useEffect, type RefObject } from 'react'
import {
  THUMBNAIL_TEXT_DEFAULTS,
  type ThumbnailConfig,
  type ThumbnailFontFamily,
  type ThumbnailTextPosition
} from '@saas/contracts'

/**
 * Stack de sistema + literal de cada família display. O literal é o fallback quando a
 * variável do next/font não está no DOM (ex.: render fora do layout raiz).
 */
const FONT_STACKS: Record<ThumbnailFontFamily, { cssVar?: string; fallback: string }> = {
  sans: { fallback: 'ui-sans-serif, system-ui, sans-serif' },
  serif: { fallback: 'ui-serif, Georgia, "Times New Roman", serif' },
  mono: { fallback: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  bebas: { cssVar: '--font-bebas', fallback: '"Bebas Neue", sans-serif' },
  anton: { cssVar: '--font-anton', fallback: '"Anton", sans-serif' },
  archivo: { cssVar: '--font-archivo', fallback: '"Archivo Black", sans-serif' }
}

/** Famílias display só têm o 400 real: nelas o peso do config não vira negrito sintético. */
const DISPLAY_FAMILIES = new Set<ThumbnailFontFamily>(['bebas', 'anton', 'archivo'])

const PADDING = 64
const TITLE_MAX_LINES = 3
const SUBTITLE_MAX_LINES = 2
const SUBTITLE_GAP = 8
/** Peso histórico do subtítulo: sem `fontWeight` explícito ele continua 500. */
const SUBTITLE_LEGACY_WEIGHT = 500

/**
 * Stack pronta para `ctx.font` e para `document.fonts.load`. As display resolvem pela
 * variável CSS que o `next/font` declara no `<html>` (`--font-bebas`, etc.).
 */
export function thumbnailFontStack(
  family: ThumbnailFontFamily = THUMBNAIL_TEXT_DEFAULTS.fontFamily
): string {
  const stack = FONT_STACKS[family] ?? FONT_STACKS.sans
  if (!stack.cssVar || typeof document === 'undefined') return stack.fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(stack.cssVar).trim()
  return value ? `${value}, ${stack.fallback}` : stack.fallback
}

function resolveWeight(
  family: ThumbnailFontFamily,
  weight: number | undefined,
  fallback: number
): number {
  if (DISPLAY_FAMILIES.has(family)) return 400
  return weight ?? fallback
}

function fontDeclaration(weight: number, size: number, family: ThumbnailFontFamily): string {
  return `${weight} ${size}px ${thumbnailFontStack(family)}`
}

/**
 * Garante que a família/peso/size usados no desenho já foram carregados. Sem isso o
 * canvas (e o PNG exportado) cairia na fonte de fallback do next/font.
 */
async function ensureThumbnailFonts(config: ThumbnailConfig): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  const family = config.fontFamily ?? THUMBNAIL_TEXT_DEFAULTS.fontFamily
  const declarations = new Set([
    fontDeclaration(
      resolveWeight(family, config.fontWeight, THUMBNAIL_TEXT_DEFAULTS.fontWeight),
      config.titleSize ?? 84,
      family
    ),
    fontDeclaration(
      resolveWeight(family, config.fontWeight, SUBTITLE_LEGACY_WEIGHT),
      config.subtitleSize ?? 40,
      family
    )
  ])

  await Promise.all(
    [...declarations].map((declaration) =>
      document.fonts.load(declaration).catch(() => [] as FontFace[])
    )
  )
  await document.fonts.ready
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

function blockStart(position: ThumbnailTextPosition, height: number, blockHeight: number): number {
  if (position === 'top') return PADDING
  if (position === 'center') return Math.max(PADDING, (height - blockHeight) / 2)
  return Math.max(PADDING, height - PADDING - blockHeight)
}

export function drawThumbnail(
  canvas: HTMLCanvasElement,
  config: ThumbnailConfig,
  image: HTMLImageElement | null
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height } = canvas

  ctx.fillStyle = config.backgroundColor ?? '#111827'
  ctx.fillRect(0, 0, width, height)

  if (image && image.complete && image.naturalWidth > 0) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
    const w = image.naturalWidth * scale
    const h = image.naturalHeight * scale
    ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
  }

  const overlay = config.overlay ?? 0
  if (overlay > 0) {
    ctx.fillStyle = `rgba(0,0,0,${overlay})`
    ctx.fillRect(0, 0, width, height)
  }

  const family = config.fontFamily ?? THUMBNAIL_TEXT_DEFAULTS.fontFamily
  const stack = thumbnailFontStack(family)
  const uppercase = config.uppercase ?? THUMBNAIL_TEXT_DEFAULTS.uppercase
  const align = config.align ?? THUMBNAIL_TEXT_DEFAULTS.align
  const verticalAlign = config.verticalAlign ?? THUMBNAIL_TEXT_DEFAULTS.verticalAlign
  const lineHeight = config.lineHeight ?? THUMBNAIL_TEXT_DEFAULTS.lineHeight
  const shadow = config.shadow ?? THUMBNAIL_TEXT_DEFAULTS.shadow
  const stroke = config.stroke ?? null
  const titleSize = config.titleSize ?? 84
  const subtitleSize = config.subtitleSize ?? 40
  const titleWeight = resolveWeight(family, config.fontWeight, THUMBNAIL_TEXT_DEFAULTS.fontWeight)
  const subtitleWeight = resolveWeight(family, config.fontWeight, SUBTITLE_LEGACY_WEIGHT)
  const titleText = uppercase ? (config.title ?? '').toUpperCase() : (config.title ?? '')
  const subtitleText = uppercase ? (config.subtitle ?? '').toUpperCase() : (config.subtitle ?? '')

  ctx.save()
  ctx.textBaseline = 'top'
  ctx.textAlign = align === 'center' ? 'center' : 'left'
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = 16
  } else {
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
  }
  const hasStroke = stroke !== null && stroke.width > 0
  if (hasStroke) {
    ctx.lineWidth = stroke.width
    ctx.strokeStyle = stroke.color
    ctx.lineJoin = 'round'
  }

  const maxWidth = width - PADDING * 2
  // Medir sempre com a fonte já aplicada: senão a quebra de linha do canvas difere do PNG.
  ctx.font = `${titleWeight} ${titleSize}px ${stack}`
  const titleLines = wrapText(ctx, titleText, maxWidth).slice(0, TITLE_MAX_LINES)
  ctx.font = `${subtitleWeight} ${subtitleSize}px ${stack}`
  const subtitleLines = wrapText(ctx, subtitleText, maxWidth).slice(0, SUBTITLE_MAX_LINES)

  const titleAdvance = titleSize * lineHeight
  const subtitleAdvance = subtitleSize * lineHeight
  const gap = titleLines.length > 0 && subtitleLines.length > 0 ? SUBTITLE_GAP : 0
  const blockHeight =
    titleLines.length * titleAdvance + gap + subtitleLines.length * subtitleAdvance

  let y = blockStart(verticalAlign, height, blockHeight)
  const x = align === 'center' ? width / 2 : PADDING
  const paintLine = (line: string, size: number, weight: number, color: string) => {
    ctx.font = `${weight} ${size}px ${stack}`
    ctx.fillStyle = color
    if (hasStroke) ctx.strokeText(line, x, y)
    ctx.fillText(line, x, y)
    y += size * lineHeight
  }

  const titleColor = config.titleColor ?? '#ffffff'
  for (const line of titleLines) paintLine(line, titleSize, titleWeight, titleColor)

  if (gap > 0) y += gap

  const subtitleColor = config.subtitleColor ?? '#e5e7eb'
  for (const line of subtitleLines) paintLine(line, subtitleSize, subtitleWeight, subtitleColor)

  ctx.restore()
}

/** Cache por URL evita recriar a imagem a cada tecla digitada no formulário. */
const imageCache = new Map<string, HTMLImageElement>()

function cachedImage(url: string): HTMLImageElement {
  const existing = imageCache.get(url)
  if (existing) return existing
  const image = new Image()
  imageCache.set(url, image)
  image.src = url
  return image
}

function loadBackgroundImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)
  const image = cachedImage(url)
  if (image.complete) return Promise.resolve(image.naturalWidth > 0 ? image : null)
  return new Promise((resolve) => {
    const settle = () => resolve(image.naturalWidth > 0 ? image : null)
    image.addEventListener('load', settle, { once: true })
    image.addEventListener('error', settle, { once: true })
  })
}

export function ThumbnailCanvas({
  config,
  backgroundUrl,
  canvasRef
}: {
  config: ThumbnailConfig
  backgroundUrl: string | null
  canvasRef: RefObject<HTMLCanvasElement | null>
}) {
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    let loadedImage: HTMLImageElement | null = null
    let imageReady = false

    const draw = () => {
      if (cancelled || !imageReady) return
      drawThumbnail(canvas, config, loadedImage)
    }

    // A fonte display do next/font só existe depois que o CSS aplica: esperar
    // `fonts.load`/`fonts.ready` aqui é o que faz o PNG sair com a mesma fonte da tela.
    void Promise.all([loadBackgroundImage(backgroundUrl), ensureThumbnailFonts(config)])
      .then(([image]) => {
        loadedImage = image
      })
      .catch(() => {})
      .then(() => {
        imageReady = true
        draw()
      })

    // Uma fonte pode terminar de carregar depois do primeiro desenho (troca de família,
    // hidratação do CSS): redesenha para o canvas não ficar no fallback.
    const fontsDone = () => draw()
    const fonts = typeof document === 'undefined' ? null : document.fonts
    fonts?.addEventListener('loadingdone', fontsDone)

    return () => {
      cancelled = true
      fonts?.removeEventListener('loadingdone', fontsDone)
    }
  }, [config, backgroundUrl, canvasRef])

  return (
    <canvas
      ref={canvasRef}
      width={1280}
      height={720}
      role="img"
      aria-label={config.title ? `Prévia da thumbnail: ${config.title}` : 'Prévia da thumbnail'}
      className="w-full rounded-md border border-border bg-muted"
    />
  )
}
