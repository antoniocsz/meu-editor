/**
 * Cliente mínimo da ElevenLabs: clonagem instantânea de voz e fala a partir de texto.
 * A chave vem de `ELEVENLABS_API_KEY` (Configurações do app desktop ou `.env`).
 */
export type SpeechFetch = (url: string, init?: RequestInit) => Promise<Response>

const API = 'https://api.elevenlabs.io/v1'
/** Modelo multilíngue (inclui português) que fala com a voz clonada. */
export const ELEVENLABS_MODEL = process.env.ELEVENLABS_MODEL ?? 'eleven_multilingual_v2'
const TIMEOUT_MS = 120_000

/** Erro com status HTTP para a rota repassar (401 chave, 402/403 plano, 429 limite…). */
export class SpeechError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

export const elevenLabsKey = () => process.env.ELEVENLABS_API_KEY?.trim() || null

/** Mensagem do erro da ElevenLabs (`detail.message` ou `detail` texto) em português quando conhecida. */
async function failure(response: Response, action: string): Promise<SpeechError> {
  let detail = ''
  try {
    const body = (await response.json()) as { detail?: { message?: string; status?: string } | string }
    detail = typeof body.detail === 'string' ? body.detail : (body.detail?.message ?? body.detail?.status ?? '')
  } catch {
    // corpo sem JSON
  }
  const lower = detail.toLowerCase()
  if (response.status === 401) return new SpeechError('a ElevenLabs recusou a chave; confira a chave em Configurações', 401)
  if (/instant_voice_cloning|can_not_use|subscription|upgrade|plan/.test(lower) || response.status === 402) {
    return new SpeechError(
      'o plano da sua conta ElevenLabs não permite clonar voz; a clonagem instantânea pede o plano Starter ou acima',
      402
    )
  }
  if (response.status === 429 || /quota|credits|limit/.test(lower)) {
    return new SpeechError('a ElevenLabs atingiu o limite de uso ou de créditos da sua conta', 429)
  }
  return new SpeechError(`ElevenLabs falhou ao ${action} (${response.status})${detail ? `: ${detail}` : ''}`, 502)
}

export interface CloneSample {
  name: string
  data: Buffer
  mime: string
}

/** Clona a voz a partir das amostras; devolve o id da voz criada na conta do usuário. */
export async function cloneVoice(fetcher: SpeechFetch, name: string, samples: CloneSample[]): Promise<string> {
  const key = elevenLabsKey()
  if (!key) throw new SpeechError('adicione a chave da ElevenLabs em Configurações', 400)
  const form = new FormData()
  form.append('name', `meu-editor · ${name}`.slice(0, 100))
  form.append('description', 'Voz clonada pelo Meu Editor a partir das gravações do avatar.')
  for (const sample of samples) {
    form.append('files', new Blob([new Uint8Array(sample.data)], { type: sample.mime }), sample.name)
  }
  const response = await fetcher(`${API}/voices/add`, {
    method: 'POST',
    headers: { 'xi-api-key': key },
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })
  if (!response.ok) throw await failure(response, 'clonar a voz')
  const body = (await response.json()) as { voice_id?: string }
  if (!body.voice_id) throw new SpeechError('a ElevenLabs não devolveu o id da voz', 502)
  return body.voice_id
}

/** Remove uma voz clonada antiga (melhor esforço: a conta tem limite de vozes). */
export async function deleteVoice(fetcher: SpeechFetch, voiceId: string) {
  const key = elevenLabsKey()
  if (!key) return
  try {
    await fetcher(`${API}/voices/${encodeURIComponent(voiceId)}`, {
      method: 'DELETE',
      headers: { 'xi-api-key': key },
      signal: AbortSignal.timeout(30_000)
    })
  } catch {
    // a voz antiga fica na conta; não impede a fala nova
  }
}

/** Texto → MP3 44,1 kHz com a voz clonada. */
export async function synthesize(fetcher: SpeechFetch, voiceId: string, text: string): Promise<Buffer> {
  const key = elevenLabsKey()
  if (!key) throw new SpeechError('adicione a chave da ElevenLabs em Configurações', 400)
  const response = await fetcher(
    `${API}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text,
        model_id: ELEVENLABS_MODEL,
        voice_settings: { stability: 0.5, similarity_boost: 0.8 }
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    }
  )
  if (!response.ok) throw await failure(response, 'gerar a fala')
  return Buffer.from(await response.arrayBuffer())
}
