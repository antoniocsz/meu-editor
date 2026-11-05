'use client'

import { useEffect, type RefObject } from 'react'
import type { ThumbnailConfig } from '@saas/contracts'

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

  const padding = 64
  ctx.textBaseline = 'top'
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 16

  let y = height * 0.55

  const titleSize = config.titleSize ?? 84
  const titleColor = config.titleColor ?? '#ffffff'
  ctx.fillStyle = titleColor
  ctx.font = `700 ${titleSize}px ui-sans-serif, system-ui, sans-serif`
  const titleLines = wrapText(ctx, config.title ?? '', width - padding * 2)
  for (const line of titleLines.slice(0, 3)) {
    ctx.fillText(line, padding, y)
    y += titleSize * 1.05
  }

  const subtitleSize = config.subtitleSize ?? 40
  ctx.fillStyle = config.subtitleColor ?? '#e5e7eb'
  ctx.font = `500 ${subtitleSize}px ui-sans-serif, system-ui, sans-serif`
  for (const line of wrapText(ctx, config.subtitle ?? '', width - padding * 2).slice(0, 2)) {
    y += 8
    ctx.fillText(line, padding, y)
    y += subtitleSize * 1.15
  }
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

    if (!backgroundUrl) {
      drawThumbnail(canvas, config, null)
      return
    }

    const image = cachedImage(backgroundUrl)
    if (image.complete && image.naturalWidth > 0) {
      drawThumbnail(canvas, config, image)
      return
    }

    image.onload = () => {
      if (!cancelled) drawThumbnail(canvas, config, image)
    }
    image.onerror = () => {
      if (!cancelled) drawThumbnail(canvas, config, null)
    }

    return () => {
      cancelled = true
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
