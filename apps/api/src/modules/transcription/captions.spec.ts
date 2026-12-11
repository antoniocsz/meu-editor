import { describe, expect, it } from 'vitest'
import { buildCaptions, normalizeWords, punctuateFromText, trimToSpeech } from './captions'

const w = (text: string, start: number, end: number) => ({ text, start, end })

describe('normalizeWords', () => {
  it('cola pontuação solta na palavra anterior e descarta vazias', () => {
    expect(normalizeWords([w(' Olá', 0, 0.4), w(',', 0.4, 0.45), w('  ', 0.5, 0.6), w(' mundo', 0.6, 1)])).toEqual([
      w('Olá,', 0, 0.45),
      w('mundo', 0.6, 1)
    ])
  })

  it('ordena por início e corrige fim antes do início', () => {
    expect(normalizeWords([w('b', 1, 1.2), w('a', 0, -1)])).toEqual([w('a', 0, 0), w('b', 1, 1.2)])
  })
})

describe('punctuateFromText', () => {
  it('troca cada palavra pela forma pontuada do texto', () => {
    const words = [w('Olá', 0, 0.3), w('tudo', 0.3, 0.6), w('bem', 0.6, 0.9), w('Sim', 1.2, 1.4)]
    expect(punctuateFromText(words, 'Olá, tudo bem? Sim.').map((item) => item.text)).toEqual([
      'Olá,',
      'tudo',
      'bem?',
      'Sim.'
    ])
  })

  it('segue em frente quando uma palavra não casa', () => {
    const words = [w('um', 0, 0.2), w('xyz', 0.2, 0.4), w('três', 0.4, 0.6)]
    expect(punctuateFromText(words, 'um, dois, três.').map((item) => item.text)).toEqual(['um,', 'xyz', 'três.'])
  })
})

describe('buildCaptions', () => {
  it('fecha o bloco no fim da frase', () => {
    const captions = buildCaptions([w('Oi.', 0, 0.3), w('Tudo', 0.4, 0.6), w('certo?', 0.6, 1)])
    expect(captions.map((item) => item.text)).toEqual(['Oi.', 'Tudo certo?'])
  })

  it('respeita o limite de caracteres', () => {
    const words = 'o problema começa no roteiro e não na edição do vídeo'
      .split(' ')
      .map((text, index) => w(text, index * 0.25, index * 0.25 + 0.2))
    const captions = buildCaptions(words)
    expect(captions.length).toBeGreaterThan(1)
    captions.forEach((caption) => expect(caption.text.length).toBeLessThanOrEqual(32))
    expect(captions.map((item) => item.text).join(' ')).toBe(words.map((item) => item.text).join(' '))
  })

  it('quebra em pausa longa e no limite de tempo', () => {
    const paused = buildCaptions([w('antes', 0, 0.4), w('depois', 1.5, 1.9)])
    expect(paused.map((item) => item.text)).toEqual(['antes', 'depois'])

    const slow = buildCaptions([w('um', 0, 0.5), w('dois', 1, 1.5), w('três', 2, 2.5), w('quatro', 3, 3.6)])
    expect(slow.map((item) => item.text)).toEqual(['um dois três', 'quatro'])
  })

  it('estica blocos curtos sem invadir o próximo', () => {
    const captions = buildCaptions([w('Oi.', 0, 0.2), w('Sim.', 0.5, 0.7), w('Fim.', 5, 5.1)])
    expect(captions[0]).toMatchObject({ start: 0, end: 0.5 })
    expect(captions[1]).toMatchObject({ start: 0.5, end: 1.3 })
    expect(captions[2]).toMatchObject({ start: 5, end: 5.8 })
    expect(new Set(captions.map((item) => item.id)).size).toBe(3)
  })

  it('lista vazia gera nenhuma legenda', () => {
    expect(buildCaptions([])).toEqual([])
  })
})

describe('regras de leitura', () => {
  it('não termina bloco em conectivo: ele abre o próximo', () => {
    const words = 'Você escreve, grava e edita sem parar todo santo dia'
      .split(' ')
      .map((text, index) => w(text, index * 0.3, index * 0.3 + 0.25))
    const captions = buildCaptions(words)
    captions.slice(0, -1).forEach((caption) => expect(caption.text).not.toMatch(/ (e|no|de|o|a)$/))
    expect(captions.map((item) => item.text).join(' ')).toBe(words.map((item) => item.text).join(' '))
  })

  it('puxa o início da palavra para o fim do silêncio anterior', () => {
    const silences = [{ start: 0, end: 2 }]
    // Começo dentro do silêncio: só o início anda.
    expect(trimToSpeech([w('Oi', 0, 2.4), w('depois', 3, 3.4)], silences)).toEqual([w('Oi', 2, 2.4), w('depois', 3, 3.4)])
    // Palavra inteira dentro do silêncio: vai para o fim dele, sem invadir a próxima.
    expect(trimToSpeech([w('Você', 0, 0.8), w('escreve', 2.3, 2.8)], silences)).toEqual([
      w('Você', 2, 2.3),
      w('escreve', 2.3, 2.8)
    ])
    // Fim que invade a pausa seguinte termina onde ela começa.
    expect(trimToSpeech([w('fim.', 3, 4.5), w('Outra', 5, 5.4)], [{ start: 3.6, end: 5 }])).toEqual([
      w('fim.', 3, 3.6),
      w('Outra', 5, 5.4)
    ])
    // Se a próxima palavra também começa no silêncio, só a última anda até o fim dele.
    expect(trimToSpeech([w('a', 0, 0.3), w('b', 0.5, 0.9)], silences)).toEqual([w('a', 0, 0.3), w('b', 2, 2.4)])
  })
})
