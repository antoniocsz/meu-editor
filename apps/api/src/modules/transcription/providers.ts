import fs from 'node:fs'
import path from 'node:path'
import type { TranscriptionProviderInfo, TranscriptionWord } from '@saas/contracts'
import { punctuateFromText } from './captions'
import { localStatus } from './local-engine'

export function listTranscriptionProviders(): TranscriptionProviderInfo[] {
  const local = localStatus()
  return [
    {
      id: 'openai',
      name: 'OpenAI (Whisper)',
      available: Boolean(process.env.OPENAI_API_KEY),
      ...(process.env.OPENAI_API_KEY ? {} : { reason: 'adicione a chave da OpenAI em Configurações' })
    },
    {
      id: 'local',
      name: 'No computador (whisper.cpp)',
      available: local.state === 'ready',
      ...(local.state === 'ready' ? {} : { reason: local.message ?? 'baixe o motor local' }),
      local
    }
  ]
}

/** Teto da chamada de transcrição: a OpenAI costuma responder em segundos para vídeo curto. */
const OPENAI_TIMEOUT_MS = 180_000
/** Limite de upload da API de áudio da OpenAI. */
export const OPENAI_MAX_BYTES = 25 * 1024 * 1024

interface OpenAiTranscription {
  text?: string
  words?: Array<{ word?: string; start?: number; end?: number }>
}

/** `whisper-1` é o modelo da OpenAI que devolve o tempo de cada palavra. */
export async function transcribeOpenAi(file: string, language: string | undefined): Promise<TranscriptionWord[]> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('adicione a chave da OpenAI em Configurações')
  const size = fs.statSync(file).size
  if (size > OPENAI_MAX_BYTES) throw new Error('áudio grande demais para a OpenAI (limite de 25 MB)')

  const form = new FormData()
  form.append('file', new Blob([fs.readFileSync(file)], { type: 'audio/mpeg' }), path.basename(file))
  form.append('model', process.env.OPENAI_TRANSCRIBE_MODEL ?? 'whisper-1')
  form.append('response_format', 'verbose_json')
  form.append('timestamp_granularities[]', 'word')
  if (language) form.append('language', language)

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS)
  })
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 240)
    throw new Error(`OpenAI respondeu ${response.status}: ${detail}`)
  }
  const body = (await response.json()) as OpenAiTranscription
  const words = (body.words ?? []).map((word) => ({
    text: word.word ?? '',
    start: word.start ?? 0,
    end: word.end ?? word.start ?? 0
  }))
  return punctuateFromText(words, body.text ?? '')
}
