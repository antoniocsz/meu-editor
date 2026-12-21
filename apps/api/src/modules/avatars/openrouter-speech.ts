/**
 * Fala pelo OpenRouter (`POST /api/v1/audio/speech`, compatível com a OpenAI). Clona sem guardar
 * nada na conta: o trecho de referência com a voz do avatar vai junto em cada pedido
 * (`input_references`). A chave é a mesma das imagens, `OPENROUTER_API_KEY`.
 */
import {
  RECOMMENDED_SPEECH_MODELS,
  portugueseVoices,
  type SpeechModelInfo
} from '@saas/contracts'
import { SpeechError, type SpeechFetch } from './elevenlabs'

const API = 'https://openrouter.ai/api/v1'
const TIMEOUT_MS = 180_000
const CATALOG_TTL_MS = 60 * 60 * 1000
/** Taxa do PCM cru do OpenRouter: 24 kHz mono 16 bits (Gemini, Azure); HeyGen devolve 44,1 kHz. */
export const OPENROUTER_PCM_RATE = 24_000
export const pcmRateFor = (modelId: string) => (modelId.startsWith('heygen/') ? 44_100 : OPENROUTER_PCM_RATE)

/**
 * Modelos que recebem a direção de fala entre colchetes dentro do próprio texto (Fish, HeyGen):
 * uma instrução longa em português seria lida em voz alta, então não vai como `instructions`.
 */
const TAGS_IN_TEXT = /^(fish-audio|heygen)\//

export const openRouterKey = () => process.env.OPENROUTER_API_KEY?.trim() || null

type Parameter = { type?: string; values?: unknown[] }
type Modality = {
  type?: string
  supported_inputs?: { references?: { max?: number } }
  supported_parameters?: { voice?: Parameter; response_format?: Parameter; instructions?: Parameter }
}
interface CatalogModel {
  id?: string
  name?: string
  description?: string
  input_modalities?: Modality[]
  output_modalities?: Modality[]
}

const strings = (values: unknown[] | undefined) =>
  (values ?? []).filter((value): value is string => typeof value === 'string' && value.length > 0)

/** Resume um modelo do catálogo (`GET /audio/speech/models`); `null` se não é de fala. */
export function summarizeModel(raw: CatalogModel): SpeechModelInfo | null {
  const speech = raw.output_modalities?.find((item) => item.type === 'speech')
  if (!raw.id || !speech) return null
  const audioInput = raw.input_modalities?.find((item) => item.type === 'audio')
  const voices = strings(speech.supported_parameters?.voice?.values)
  const formats = strings(speech.supported_parameters?.response_format?.values)
  return {
    id: raw.id,
    name: raw.name?.trim() || raw.id,
    description: raw.description?.trim() ?? '',
    cloning: (audioInput?.supported_inputs?.references?.max ?? 0) > 0,
    voices,
    portugueseVoices: portugueseVoices(voices),
    formats: formats.length > 0 ? formats : ['pcm'],
    recommended: RECOMMENDED_SPEECH_MODELS.includes(raw.id),
    instructions: Boolean(speech.supported_parameters?.instructions) && !TAGS_IN_TEXT.test(raw.id)
  }
}

/** Sugeridos primeiro (na ordem da lista), depois o resto pelo nome; versões `:free` ficam fora. */
export function sortModels(models: SpeechModelInfo[]): SpeechModelInfo[] {
  const rank = (id: string) => {
    const index = RECOMMENDED_SPEECH_MODELS.indexOf(id)
    return index === -1 ? RECOMMENDED_SPEECH_MODELS.length : index
  }
  return models
    .filter((model) => !model.id.endsWith(':free'))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name))
}

/** Formato pedido: MP3 (menor), senão WAV, senão PCM cru (vira WAV aqui). */
export function pickFormat(model: SpeechModelInfo): 'mp3' | 'wav' | 'pcm' {
  if (model.formats.includes('mp3')) return 'mp3'
  if (model.formats.includes('wav')) return 'wav'
  return 'pcm'
}

/** Cabeçalho WAV para PCM 16 bits mono: o FFmpeg lê o resultado como qualquer outro áudio. */
export function pcmToWav(pcm: Buffer, sampleRate = OPENROUTER_PCM_RATE): Buffer {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

/** Erro do OpenRouter (`{ error: { message } }`) em português quando o motivo é conhecido. */
async function failure(response: Response): Promise<SpeechError> {
  let detail = ''
  try {
    const body = (await response.json()) as { error?: { message?: string } | string }
    detail = typeof body.error === 'string' ? body.error : (body.error?.message ?? '')
  } catch {
    // corpo sem JSON
  }
  if (response.status === 401) return new SpeechError('o OpenRouter recusou a chave; confira a chave em Configurações', 401)
  if (response.status === 402) {
    return new SpeechError('sua conta do OpenRouter está sem créditos; adicione créditos em openrouter.ai › Credits', 402)
  }
  if (response.status === 429) return new SpeechError('o OpenRouter atingiu o limite de pedidos; tente de novo em instantes', 429)
  if (response.status === 400 || response.status === 404 || response.status === 413) {
    return new SpeechError(`o OpenRouter recusou o pedido${detail ? `: ${detail}` : ''}`, 400)
  }
  return new SpeechError(`OpenRouter falhou ao gerar a fala (${response.status})${detail ? `: ${detail}` : ''}`, 502)
}

export interface ReferenceClip {
  data: Buffer
  mime: string
  /** O que é dito no trecho; vai como parte `text` logo depois do áudio. */
  transcript?: string | null
}

export interface OpenRouterSpeakInput {
  model: string
  text: string
  /** Voz pronta do modelo; `null` usa o trecho de referência (clonagem). */
  voice: string | null
  reference: ReferenceClip | null
  /** Jeito de falar; vai como `instructions` só se o modelo aceita. */
  style?: string | null
}

export function createOpenRouterSpeech(fetcher: SpeechFetch, now: () => number = Date.now) {
  let catalog: { at: number; models: SpeechModelInfo[] } | null = null

  async function models(): Promise<SpeechModelInfo[]> {
    if (catalog && now() - catalog.at < CATALOG_TTL_MS) return catalog.models
    const key = openRouterKey()
    let response: Response
    try {
      response = await fetcher(`${API}/audio/speech/models`, {
        headers: key ? { authorization: `Bearer ${key}` } : {},
        signal: AbortSignal.timeout(30_000)
      })
    } catch {
      throw new SpeechError('não consegui falar com o OpenRouter; confira a internet', 502)
    }
    if (!response.ok) throw await failure(response)
    const body = (await response.json()) as { data?: CatalogModel[] }
    const list = sortModels(
      (body.data ?? []).map(summarizeModel).filter((model): model is SpeechModelInfo => model !== null)
    )
    catalog = { at: now(), models: list }
    return list
  }

  async function model(id: string): Promise<SpeechModelInfo> {
    const found = (await models()).find((item) => item.id === id)
    if (!found) throw new SpeechError(`o modelo ${id} não está mais no OpenRouter; escolha outro em Avatares`, 400)
    return found
  }

  /** Texto → áudio (MP3, ou WAV quando o modelo só devolve WAV/PCM). */
  async function speak(input: OpenRouterSpeakInput): Promise<Buffer> {
    const key = openRouterKey()
    if (!key) throw new SpeechError('adicione a chave do OpenRouter em Configurações', 400)
    const info = await model(input.model)
    if (!input.voice && !info.cloning) {
      throw new SpeechError(`escolha uma voz de ${info.name} em Avatares (este modelo não clona a voz)`, 400)
    }
    if (!input.voice && !input.reference) {
      throw new SpeechError('grave a voz do avatar em Avatares antes de gerar falas', 400)
    }
    const format = pickFormat(info)
    const body: Record<string, unknown> = { model: info.id, input: input.text, response_format: format }
    if (input.style && info.instructions) body.instructions = input.style
    if (input.voice) body.voice = input.voice
    else if (input.reference) {
      const references: unknown[] = [
        {
          type: 'input_audio',
          input_audio: { data: `data:${input.reference.mime};base64,${input.reference.data.toString('base64')}` }
        }
      ]
      if (input.reference.transcript) references.push({ type: 'text', text: input.reference.transcript })
      body.input_references = references
    }
    let response: Response
    try {
      response = await fetcher(`${API}/audio/speech`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'x-title': 'Meu Editor' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      })
    } catch {
      throw new SpeechError('não consegui falar com o OpenRouter; confira a internet', 502)
    }
    if (!response.ok) throw await failure(response)
    if ((response.headers.get('content-type') ?? '').includes('json')) {
      throw new SpeechError('o OpenRouter não devolveu áudio; tente de novo', 502)
    }
    const audio = Buffer.from(await response.arrayBuffer())
    if (audio.length === 0) throw new SpeechError('o OpenRouter devolveu um áudio vazio; tente de novo', 502)
    const hasHeader = audio.subarray(0, 4).toString('latin1') === 'RIFF'
    return format === 'pcm' && !hasHeader ? pcmToWav(audio, pcmRateFor(info.id)) : audio
  }

  return { models, speak }
}

export type OpenRouterSpeech = ReturnType<typeof createOpenRouterSpeech>
