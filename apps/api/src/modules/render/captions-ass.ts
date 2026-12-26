import { captionWords, type CaptionStyle, type VideoCaption } from '@saas/contracts'

/** `#F5B23D` → `&H003DB2F5&` (o ASS guarda as cores como AABBGGRR). */
export function assColor(hex: string): string {
  const value = hex.replace('#', '')
  const [r, g, b] = [value.slice(0, 2), value.slice(2, 4), value.slice(4, 6)]
  return `&H00${b}${g}${r}&`.toUpperCase()
}

/** 3.456 → `0:00:03.46` (centésimos, como o ASS pede). */
export function assTime(seconds: number): string {
  const centis = Math.max(0, Math.round(seconds * 100))
  const h = Math.floor(centis / 360000)
  const m = Math.floor((centis % 360000) / 6000)
  const s = Math.floor((centis % 6000) / 100)
  const cs = centis % 100
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

/** Tira o que o ASS leria como comando: chaves de override e barras invertidas. */
const escapeText = (text: string) => text.replace(/[{}]/g, '').replace(/\\/g, '／').replace(/\s+/g, ' ').trim()

export interface AssLayout {
  width: number
  height: number
  /** Nome da fonte (precisa existir no `fontsdir` passado ao filtro). */
  font: string
  /** Distância da legenda até a base, em pixels (sem ela, 12% da altura). */
  bottom?: number
}

/**
 * Proporções compartilhadas com o player: o tamanho sai do lado menor do quadro e a legenda fica
 * a 12% da base, acima da área que as redes cobrem com botões.
 */
export const CAPTION_LAYOUT = {
  highlightSize: 0.068,
  wordSize: 0.11,
  bottomMargin: 0.12
} as const

/**
 * Arquivo ASS das legendas destacadas. Um evento por palavra: em `highlight`, a frase inteira com
 * a palavra da vez colorida; em `word`, só a palavra. Antes da primeira palavra, a frase aparece
 * sem destaque (no `highlight`).
 */
export function buildCaptionsAss(captions: VideoCaption[], style: CaptionStyle, layout: AssLayout): string {
  const short = Math.min(layout.width, layout.height)
  const isWord = style.preset === 'word'
  const size = Math.round(short * (isWord ? CAPTION_LAYOUT.wordSize : CAPTION_LAYOUT.highlightSize))
  const outline = Math.max(2, Math.round(size / 14))
  const margin = layout.bottom ?? Math.round(layout.height * CAPTION_LAYOUT.bottomMargin)
  const side = Math.round(layout.width * 0.07)
  const color = assColor(style.color)
  const white = '&H00FFFFFF&'

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${layout.width}`,
    `PlayResY: ${layout.height}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Caption,${layout.font},${size},${isWord ? color : white},${white},&H00000000&,&H80000000&,-1,0,0,0,100,100,0,0,1,${outline},${Math.round(outline / 2)},2,${side},${side},${margin},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ]

  const events: string[] = []
  const push = (start: number, end: number, text: string) => {
    if (end - start < 0.01 || !text) return
    events.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Caption,,0,0,0,,${text}`)
  }

  for (const caption of captions) {
    if (!(caption.end > caption.start)) continue
    const words = captionWords(caption)
      .map((word) => ({ ...word, text: escapeText(word.text) }))
      .filter((word) => word.text)
    if (words.length === 0) continue

    if (!isWord && words[0]!.start > caption.start) {
      push(caption.start, words[0]!.start, words.map((word) => word.text).join(' '))
    }
    words.forEach((word, index) => {
      const start = Math.max(caption.start, word.start)
      const end = Math.min(caption.end, words[index + 1]?.start ?? caption.end)
      const text = isWord
        ? word.text
        : words.map((item, i) => (i === index ? `{\\c${color}}${item.text}{\\c${white}}` : item.text)).join(' ')
      push(start, end, text)
    })
  }

  return [...header, ...events, ''].join('\n')
}
