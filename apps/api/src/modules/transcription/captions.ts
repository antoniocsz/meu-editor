import { randomUUID } from 'node:crypto'
import type { TranscriptionWord, VideoCaption } from '@saas/contracts'

export interface CaptionRules {
  /** Caracteres por bloco: cabe em duas linhas curtas na tela vertical. */
  maxChars: number
  /** Segundos por bloco. */
  maxSeconds: number
  /** Silêncio entre palavras que fecha o bloco. */
  pauseSeconds: number
  /** Duração mínima de um bloco, para dar tempo de ler (sem invadir o próximo). */
  minSeconds: number
}

export const DEFAULT_CAPTION_RULES: CaptionRules = {
  maxChars: 32,
  maxSeconds: 3.5,
  pauseSeconds: 0.6,
  minSeconds: 0.8
}

const round2 = (value: number) => Math.round(value * 100) / 100

/** Palavras curtas que não fecham bem um bloco ("grava e" / "começa no"): passam para o próximo. */
const CONNECTORS = new Set(
  'e o a os as de do da dos das no na nos nas em um uma que mas ou para pra por com se ao the and of to in a an'.split(' ')
)

export interface Silence {
  start: number
  end: number
}

/**
 * O Whisper costuma pôr o início da palavra (ou a palavra inteira) dentro do silêncio que vem
 * antes — a primeira fala "começa" em 0 s mesmo depois de um clipe mudo. Puxa a palavra para o
 * fim do silêncio, sem passar do início da próxima.
 */
export function trimToSpeech(words: TranscriptionWord[], silences: Silence[]): TranscriptionWord[] {
  const result = words.map((word) => ({ ...word }))
  result.forEach((word, index) => {
    const silence = silences.find((item) => word.start >= item.start - 0.05 && word.start < item.end - 0.05)
    if (!silence) return
    const nextStart = result[index + 1]?.start ?? Number.POSITIVE_INFINITY
    if (silence.end >= nextStart) return
    const duration = Math.max(0.1, word.end - word.start)
    if (word.end <= silence.end) {
      word.end = Math.min(nextStart, silence.end + Math.min(duration, 0.6))
    }
    word.start = silence.end
  })
  // Fim que invade o silêncio seguinte (pausa antes da próxima palavra) termina onde ele começa.
  result.forEach((word) => {
    const silence = silences.find((item) => item.start > word.start + 0.1 && item.start < word.end)
    if (silence) word.end = silence.start
  })
  return result
}

const PUNCTUATION_ONLY = /^[\p{P}\p{S}]+$/u
const SENTENCE_END = /[.!?…]["')\]]*$/u
const SOFT_BREAK = /[,;:]["')\]]*$/u

/** Forma de comparação: sem acento, pontuação ou caixa. */
const comparable = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase()

/**
 * Limpa a lista de palavras: tira espaços, descarta vazias e cola pontuação solta na palavra
 * anterior (o whisper.cpp às vezes devolve "," como token próprio). Garante ordem e fim ≥ início.
 */
export function normalizeWords(words: TranscriptionWord[]): TranscriptionWord[] {
  const result: TranscriptionWord[] = []
  for (const word of [...words].sort((a, b) => a.start - b.start)) {
    const text = word.text.trim()
    if (!text) continue
    const previous = result[result.length - 1]
    if (previous && PUNCTUATION_ONLY.test(text)) {
      previous.text = `${previous.text}${text}`
      previous.end = Math.max(previous.end, word.end)
      continue
    }
    const start = Math.max(0, word.start)
    result.push({ text, start, end: Math.max(start, word.end) })
  }
  return result
}

/**
 * A OpenAI devolve as palavras sem pontuação e o texto corrido com pontuação. Casa as duas
 * listas em sequência e troca cada palavra pela forma pontuada; se perder o passo, segue sem
 * pontuar aquela palavra.
 */
export function punctuateFromText(words: TranscriptionWord[], text: string): TranscriptionWord[] {
  const tokens = text.split(/\s+/).filter(Boolean)
  let cursor = 0
  return words.map((word) => {
    const target = comparable(word.text)
    for (let look = cursor; look < Math.min(tokens.length, cursor + 4); look += 1) {
      const token = tokens[look]!
      if (comparable(token) === target) {
        cursor = look + 1
        return { ...word, text: token }
      }
    }
    return word
  })
}

/** Agrupa as palavras em blocos curtos de legenda. */
export function buildCaptions(
  input: TranscriptionWord[],
  rules: CaptionRules = DEFAULT_CAPTION_RULES
): VideoCaption[] {
  const words = normalizeWords(input)
  const groups: TranscriptionWord[][] = []
  let current: TranscriptionWord[] = []

  const flush = () => {
    if (current.length > 0) groups.push(current)
    current = []
  }

  words.forEach((word, index) => {
    if (current.length > 0) {
      const first = current[0]!
      const last = current[current.length - 1]!
      const length = current.map((item) => item.text).join(' ').length + 1 + word.text.length
      const tooLong = length > rules.maxChars
      const tooSlow = word.end - first.start > rules.maxSeconds
      const paused = word.start - last.end > rules.pauseSeconds
      if (paused) flush()
      else if (tooLong || tooSlow) {
        // Não termina o bloco num conectivo: ele abre o próximo.
        const carry: TranscriptionWord[] = []
        while (current.length > 1 && CONNECTORS.has(comparable(current[current.length - 1]!.text))) {
          carry.unshift(current.pop()!)
        }
        flush()
        current = carry
      }
    }
    current.push(word)

    const text = current.map((item) => item.text).join(' ')
    const next = words[index + 1]
    if (SENTENCE_END.test(word.text)) flush()
    else if (SOFT_BREAK.test(word.text) && text.length >= rules.maxChars / 2) flush()
    else if (!next) flush()
  })

  return groups.map((group, index) => {
    const start = group[0]!.start
    const naturalEnd = group[group.length - 1]!.end
    const nextStart = groups[index + 1]?.[0]?.start ?? Number.POSITIVE_INFINITY
    const end = Math.min(Math.max(naturalEnd, start + rules.minSeconds), Math.max(naturalEnd, nextStart))
    return {
      id: randomUUID().slice(0, 8),
      text: group.map((item) => item.text).join(' '),
      start: round2(start),
      end: round2(Math.max(end, start + 0.05)),
      words: group.map((item) => ({ text: item.text, start: round2(item.start), end: round2(item.end) }))
    }
  })
}
