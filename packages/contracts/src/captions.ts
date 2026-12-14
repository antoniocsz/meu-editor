import type { VideoCaption, VideoCaptionWord } from './video'

const round3 = (value: number) => Math.round(value * 1000) / 1000

/**
 * Palavras da legenda com o tempo de cada uma, para o destaque palavra a palavra (player e render
 * usam a mesma conta).
 * - Com `words` no mesmo número das palavras do texto: o texto vem da legenda (pode ter sido
 *   corrigido) e o tempo, da transcrição — reescalado para `[start, end]` se a legenda foi movida.
 * - Sem `words`, ou se o texto ganhou/perdeu palavras: distribui o tempo pelo tamanho de cada palavra.
 */
export function captionWords(caption: Pick<VideoCaption, 'text' | 'start' | 'end' | 'words'>): VideoCaptionWord[] {
  const tokens = caption.text.split(/\s+/).filter(Boolean)
  const span = Math.max(0, caption.end - caption.start)
  if (tokens.length === 0) return []

  const timed = caption.words
  if (timed && timed.length === tokens.length) {
    const from = timed[0]!.start
    const to = timed[timed.length - 1]!.end
    // Palavras dentro da legenda ficam onde a transcrição pôs; fora dela (legenda movida ou
    // encurtada), os tempos são levados para `[start, end]`.
    const inside = from >= caption.start - 0.05 && to <= caption.end + 0.05
    if (inside) {
      return tokens.map((text, index) => {
        const start = Math.min(Math.max(timed[index]!.start, caption.start), caption.end)
        const end = Math.min(Math.max(timed[index]!.end, start), caption.end)
        return { text, start: round3(start), end: round3(end) }
      })
    }
    const scale = to > from ? span / (to - from) : 0
    return tokens.map((text, index) => {
      const word = timed[index]!
      const start = scale > 0 ? caption.start + (word.start - from) * scale : caption.start + (span * index) / tokens.length
      const end = scale > 0 ? caption.start + (word.end - from) * scale : caption.start + (span * (index + 1)) / tokens.length
      return { text, start: round3(start), end: round3(Math.max(start, end)) }
    })
  }

  const weights = tokens.map((text) => text.length + 1)
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let cursor = caption.start
  return tokens.map((text, index) => {
    const start = cursor
    cursor += (span * weights[index]!) / total
    return { text, start: round3(start), end: round3(cursor) }
  })
}

/**
 * Índice da palavra que está sendo falada em `time`: a última que já começou. Entre palavras, a
 * anterior segue destacada; antes da primeira, -1.
 */
export function activeWordIndex(words: VideoCaptionWord[], time: number): number {
  let active = -1
  words.forEach((word, index) => {
    if (word.start <= time) active = index
  })
  return active
}
