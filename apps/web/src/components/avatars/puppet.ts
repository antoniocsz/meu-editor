import type { MouthShape } from '@saas/contracts'

/** Cores do bonequinho pronto. */
export interface PuppetColors {
  skin: string
  hair: string
  shirt: string
}

export const DEFAULT_PUPPET: PuppetColors = { skin: '#F2C29B', hair: '#3B2A20', shirt: '#F5B23D' }

/** Tamanho das imagens geradas (retrato 4:5, fundo transparente). */
export const PUPPET_SIZE = { width: 512, height: 640 } as const

const MOUTH_INSIDE = '#5B1A1F'
const TONGUE = '#E06A6A'
const TEETH = '#FFFFFF'

/** Escurece uma cor `#rrggbb` (contornos dos lábios e sombras). */
function shade(hex: string, amount: number) {
  const value = Number.parseInt(hex.slice(1), 16)
  const channel = (shift: number) => Math.max(0, Math.min(255, Math.round(((value >> shift) & 255) * (1 - amount))))
  return `#${[16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('')}`
}

/** Boca de cada formato, centrada em (256, 352). */
function mouth(shape: MouthShape, lip: string): string {
  const cx = 256
  const cy = 352
  switch (shape) {
    case 'X':
      return `<path d="M${cx - 34} ${cy - 4} Q${cx} ${cy + 16} ${cx + 34} ${cy - 4}" fill="none" stroke="${lip}" stroke-width="7" stroke-linecap="round"/>`
    case 'A':
      return `<path d="M${cx - 30} ${cy} Q${cx} ${cy + 6} ${cx + 30} ${cy}" fill="none" stroke="${lip}" stroke-width="10" stroke-linecap="round"/>`
    case 'B':
      return (
        `<path d="M${cx - 32} ${cy - 4} Q${cx} ${cy - 10} ${cx + 32} ${cy - 4} Q${cx} ${cy + 18} ${cx - 32} ${cy - 4}Z" fill="${MOUTH_INSIDE}" stroke="${lip}" stroke-width="5" stroke-linejoin="round"/>` +
        `<rect x="${cx - 20}" y="${cy - 8}" width="40" height="7" rx="3" fill="${TEETH}"/>`
      )
    case 'C':
      return (
        `<ellipse cx="${cx}" cy="${cy + 4}" rx="36" ry="22" fill="${MOUTH_INSIDE}" stroke="${lip}" stroke-width="5"/>` +
        `<rect x="${cx - 24}" y="${cy - 16}" width="48" height="8" rx="3" fill="${TEETH}"/>` +
        `<ellipse cx="${cx}" cy="${cy + 16}" rx="20" ry="7" fill="${TONGUE}"/>`
      )
    case 'D':
      return (
        `<ellipse cx="${cx}" cy="${cy + 10}" rx="44" ry="38" fill="${MOUTH_INSIDE}" stroke="${lip}" stroke-width="5"/>` +
        `<rect x="${cx - 28}" y="${cy - 26}" width="56" height="10" rx="4" fill="${TEETH}"/>` +
        `<ellipse cx="${cx}" cy="${cy + 32}" rx="26" ry="11" fill="${TONGUE}"/>`
      )
    case 'E':
      return (
        `<ellipse cx="${cx}" cy="${cy + 6}" rx="26" ry="30" fill="${MOUTH_INSIDE}" stroke="${lip}" stroke-width="6"/>` +
        `<ellipse cx="${cx}" cy="${cy + 24}" rx="14" ry="6" fill="${TONGUE}"/>`
      )
    case 'F':
      return (
        `<ellipse cx="${cx}" cy="${cy + 2}" rx="17" ry="19" fill="${lip}"/>` +
        `<ellipse cx="${cx}" cy="${cy + 2}" rx="8" ry="10" fill="${MOUTH_INSIDE}"/>`
      )
    case 'G':
      return (
        `<path d="M${cx - 32} ${cy - 6} Q${cx} ${cy - 12} ${cx + 32} ${cy - 6} Q${cx} ${cy + 14} ${cx - 32} ${cy - 6}Z" fill="${MOUTH_INSIDE}" stroke="${lip}" stroke-width="5" stroke-linejoin="round"/>` +
        `<rect x="${cx - 22}" y="${cy - 10}" width="44" height="12" rx="3" fill="${TEETH}"/>` +
        `<path d="M${cx - 30} ${cy + 6} Q${cx} ${cy + 14} ${cx + 30} ${cy + 6}" fill="none" stroke="${lip}" stroke-width="6" stroke-linecap="round"/>`
      )
    case 'H':
      return (
        `<ellipse cx="${cx}" cy="${cy + 6}" rx="36" ry="24" fill="${MOUTH_INSIDE}" stroke="${lip}" stroke-width="5"/>` +
        `<ellipse cx="${cx}" cy="${cy - 4}" rx="18" ry="9" fill="${TONGUE}"/>`
      )
  }
}

/** SVG do bonequinho com o formato de boca pedido (fundo transparente). */
export function puppetSvg(colors: PuppetColors, shape: MouthShape): string {
  const { skin, hair, shirt } = colors
  const lip = shade(skin, 0.45)
  const skinShadow = shade(skin, 0.12)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PUPPET_SIZE.width}" height="${PUPPET_SIZE.height}" viewBox="0 0 512 640">
  <path d="M86 640 Q96 500 256 488 Q416 500 426 640Z" fill="${shirt}"/>
  <path d="M206 500 Q256 540 306 500" fill="none" stroke="${shade(shirt, 0.25)}" stroke-width="8" stroke-linecap="round"/>
  <rect x="218" y="410" width="76" height="92" rx="30" fill="${skinShadow}"/>
  <ellipse cx="104" cy="290" rx="28" ry="38" fill="${skinShadow}"/>
  <ellipse cx="408" cy="290" rx="28" ry="38" fill="${skinShadow}"/>
  <ellipse cx="256" cy="282" rx="156" ry="168" fill="${skin}"/>
  <path d="M100 262 Q96 112 256 104 Q416 112 412 262 Q390 186 300 172 Q330 200 318 214 Q262 166 196 176 Q130 190 100 262Z" fill="${hair}"/>
  <path d="M176 224 Q200 210 224 222" fill="none" stroke="${hair}" stroke-width="9" stroke-linecap="round"/>
  <path d="M288 222 Q312 210 336 224" fill="none" stroke="${hair}" stroke-width="9" stroke-linecap="round"/>
  <ellipse cx="200" cy="270" rx="25" ry="29" fill="#FFFFFF"/>
  <ellipse cx="312" cy="270" rx="25" ry="29" fill="#FFFFFF"/>
  <circle cx="204" cy="276" r="13" fill="#2B2320"/>
  <circle cx="308" cy="276" r="13" fill="#2B2320"/>
  <circle cx="209" cy="270" r="4.5" fill="#FFFFFF"/>
  <circle cx="313" cy="270" r="4.5" fill="#FFFFFF"/>
  <path d="M256 290 Q246 318 260 322" fill="none" stroke="${skinShadow}" stroke-width="6" stroke-linecap="round"/>
  <ellipse cx="166" cy="330" rx="24" ry="13" fill="#F28B82" opacity="0.45"/>
  <ellipse cx="346" cy="330" rx="24" ry="13" fill="#F28B82" opacity="0.45"/>
  ${mouth(shape, lip)}
</svg>`
}

/** Desenha o SVG num canvas e devolve o PNG (transparente). */
export async function svgToPng(
  svg: string,
  size: { width: number; height: number } = PUPPET_SIZE
): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas indisponível')
    context.drawImage(image, 0, 0, size.width, size.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('falha ao gerar o PNG'))), 'image/png')
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
