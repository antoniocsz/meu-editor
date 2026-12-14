import { describe, expect, it } from 'vitest'
import { activeWordIndex, captionWords } from '@saas/contracts'
import { assColor, assTime, buildCaptionsAss } from './captions-ass'

describe('captionWords', () => {
  it('distribui o tempo pelo tamanho das palavras quando não há words', () => {
    const words = captionWords({ text: 'um três', start: 0, end: 2 })
    expect(words).toEqual([
      { text: 'um', start: 0, end: 0.75 },
      { text: 'três', start: 0.75, end: 2 }
    ])
  })

  it('usa os tempos da transcrição e o texto (corrigido) da legenda', () => {
    const words = captionWords({
      text: 'Olá, mundo!',
      start: 1,
      end: 2,
      words: [
        { text: 'Ola', start: 1, end: 1.4 },
        { text: 'mundo', start: 1.5, end: 2 }
      ]
    })
    expect(words).toEqual([
      { text: 'Olá,', start: 1, end: 1.4 },
      { text: 'mundo!', start: 1.5, end: 2 }
    ])
  })

  it('reescala as palavras quando a legenda é movida', () => {
    const words = captionWords({
      text: 'a b',
      start: 10,
      end: 12,
      words: [
        { text: 'a', start: 1, end: 1.5 },
        { text: 'b', start: 1.5, end: 2 }
      ]
    })
    expect(words).toEqual([
      { text: 'a', start: 10, end: 11 },
      { text: 'b', start: 11, end: 12 }
    ])
  })

  it('volta a distribuir se o texto ganhou palavras', () => {
    const words = captionWords({ text: 'a b c', start: 0, end: 3, words: [{ text: 'a', start: 0, end: 3 }] })
    expect(words.map((word) => word.text)).toEqual(['a', 'b', 'c'])
    expect(words[2]!.end).toBe(3)
  })

  it('acha a palavra falada', () => {
    const words = captionWords({ text: 'a b', start: 1, end: 3 })
    expect(activeWordIndex(words, 0.5)).toBe(-1)
    expect(activeWordIndex(words, 1.2)).toBe(0)
    expect(activeWordIndex(words, 2.5)).toBe(1)
  })
})

describe('ASS', () => {
  it('converte cor e tempo', () => {
    expect(assColor('#F5B23D')).toBe('&H003DB2F5&')
    expect(assTime(3.456)).toBe('0:00:03.46')
    expect(assTime(3725.5)).toBe('1:02:05.50')
  })

  const caption = {
    id: 'c',
    text: 'Olá {mundo}',
    start: 1,
    end: 3,
    words: [
      { text: 'Olá', start: 1.5, end: 2 },
      { text: 'mundo', start: 2, end: 3 }
    ]
  }
  const layout = { width: 1080, height: 1920, font: 'Arial' }

  it('highlight: frase sem destaque antes da 1ª palavra e um evento por palavra', () => {
    const ass = buildCaptionsAss([caption], { preset: 'highlight', color: '#F5B23D' }, layout)
    const events = ass.split('\n').filter((line) => line.startsWith('Dialogue:'))
    expect(events).toEqual([
      'Dialogue: 0,0:00:01.00,0:00:01.50,Caption,,0,0,0,,Olá mundo',
      'Dialogue: 0,0:00:01.50,0:00:02.00,Caption,,0,0,0,,{\\c&H003DB2F5&}Olá{\\c&H00FFFFFF&} mundo',
      'Dialogue: 0,0:00:02.00,0:00:03.00,Caption,,0,0,0,,Olá {\\c&H003DB2F5&}mundo{\\c&H00FFFFFF&}'
    ])
    expect(ass).toContain('PlayResX: 1080')
    expect(ass).toMatch(/Style: Caption,Arial,73,&H00FFFFFF&/)
  })

  it('word: só a palavra, grande e colorida', () => {
    const ass = buildCaptionsAss([caption], { preset: 'word', color: '#22D3EE' }, layout)
    const events = ass.split('\n').filter((line) => line.startsWith('Dialogue:'))
    expect(events.map((line) => line.split(',,0,0,0,,')[1])).toEqual(['Olá', 'mundo'])
    expect(ass).toMatch(/Style: Caption,Arial,119,&H00EED322&/)
  })

  it('ignora legenda sem duração ou sem texto', () => {
    const ass = buildCaptionsAss(
      [
        { id: 'a', text: 'x', start: 2, end: 2 },
        { id: 'b', text: '  ', start: 0, end: 1 }
      ],
      { preset: 'highlight', color: '#F5B23D' },
      layout
    )
    expect(ass).not.toContain('Dialogue:')
  })
})
