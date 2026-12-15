import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { LocalEngineStatus, TranscriptionWord } from '@saas/contracts'
import { dataRoot } from '../../storage'

/**
 * Arquivos do motor local, com versão e SHA-256 fixos: o download só é aceito se o hash bater.
 * - whisper.cpp b5907, build oficial para Windows x64 (CPU), do GitHub do projeto.
 * - Modelo `small` quantizado (q5_1): bem melhor que o `base` em português e do mesmo porte.
 */
export const LOCAL_FILES = {
  binary: {
    url: 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip',
    sha256: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b',
    bytes: 9_168_428,
    fileName: 'whisper-bin-x64.zip'
  },
  model: {
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin',
    sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb',
    bytes: 190_085_487,
    fileName: 'ggml-small-q5_1.bin'
  }
} as const

const engineRoot = () => path.join(dataRoot(), 'whisper')
const binDir = () => path.join(engineRoot(), 'bin')
const modelPath = () => process.env.WHISPER_CPP_MODEL || path.join(engineRoot(), LOCAL_FILES.model.fileName)

/** Só há build oficial pronto para Windows x64; nos outros sistemas, aponte `WHISPER_CPP_BIN`. */
const canDownloadBinary = () => process.platform === 'win32' && process.arch === 'x64'

function findCli(dir: string): string | null {
  if (!fs.existsSync(dir)) return null
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = findCli(full)
      if (found) return found
    } else if (entry.name === 'whisper-cli.exe' || entry.name === 'whisper-cli') {
      return full
    }
  }
  return null
}

export function cliPath(): string | null {
  if (process.env.WHISPER_CPP_BIN) return fs.existsSync(process.env.WHISPER_CPP_BIN) ? process.env.WHISPER_CPP_BIN : null
  return findCli(binDir())
}

function modelReady(): boolean {
  const file = modelPath()
  if (!fs.existsSync(file)) return false
  // Modelo próprio (WHISPER_CPP_MODEL) não tem tamanho conhecido; o baixado tem.
  return Boolean(process.env.WHISPER_CPP_MODEL) || fs.statSync(file).size === LOCAL_FILES.model.bytes
}

let install: { progress: number } | null = null
let lastError: string | null = null

export function localStatus(): LocalEngineStatus {
  const hasCli = Boolean(cliPath())
  const hasModel = modelReady()
  const downloadBytes = (hasCli ? 0 : LOCAL_FILES.binary.bytes) + (hasModel ? 0 : LOCAL_FILES.model.bytes)
  if (install) return { state: 'downloading', progress: install.progress, downloadBytes }
  if (hasCli && hasModel) return { state: 'ready', downloadBytes: 0 }
  if (!hasCli && !canDownloadBinary()) {
    return {
      state: 'error',
      downloadBytes,
      message: 'neste sistema, instale o whisper.cpp e defina WHISPER_CPP_BIN'
    }
  }
  if (lastError) return { state: 'error', downloadBytes, message: lastError }
  return { state: 'missing', downloadBytes }
}

export type Fetcher = (url: string) => Promise<Response>

/** Baixa para `.part`, conferindo SHA-256 e tamanho; só renomeia se tudo bater. */
export async function download(
  file: { url: string; sha256: string; bytes: number },
  target: string,
  onBytes: (bytes: number) => void,
  fetcher: Fetcher
) {
  const partial = `${target}.part`
  const response = await fetcher(file.url)
  if (!response.ok || !response.body) throw new Error(`download falhou (${response.status}): ${file.url}`)
  const hash = createHash('sha256')
  let received = 0
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      hash.update(chunk)
      received += chunk.length
      onBytes(chunk.length)
      callback(null, chunk)
    }
  })
  try {
    await pipeline(Readable.fromWeb(response.body as never), meter, fs.createWriteStream(partial))
    const digest = hash.digest('hex')
    if (received !== file.bytes || digest !== file.sha256) {
      throw new Error(`arquivo baixado não confere (tamanho ou hash): ${path.basename(target)}`)
    }
    fs.renameSync(partial, target)
  } finally {
    fs.rmSync(partial, { force: true })
  }
}

/** Extrai o zip com o `tar` do Windows (bsdtar, presente desde o Windows 10). */
export function extractZip(zip: string, dir: string): Promise<void> {
  const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  return new Promise((resolve, reject) => {
    const child = spawn(tar, ['-xf', zip, '-C', dir], { shell: false, stdio: 'ignore' })
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`falha ao extrair o motor (${code})`))))
  })
}

/**
 * Baixa o que falta do motor local. Idempotente: se já está baixando ou pronto, não faz nada.
 * Roda em segundo plano; o andamento aparece em `localStatus()`.
 */
export function startLocalInstall(fetcher: Fetcher = (url) => fetch(url)): Promise<void> {
  if (install) return Promise.resolve()
  const status = localStatus()
  if (status.state === 'ready') return Promise.resolve()
  if (!cliPath() && !canDownloadBinary()) return Promise.resolve()

  const total = status.downloadBytes
  let done = 0
  install = { progress: 0 }
  lastError = null
  const onBytes = (bytes: number) => {
    done += bytes
    if (install) install.progress = total > 0 ? Math.min(1, done / total) : 1
  }

  const run = async () => {
    fs.mkdirSync(engineRoot(), { recursive: true })
    if (!cliPath()) {
      const zip = path.join(engineRoot(), LOCAL_FILES.binary.fileName)
      await download(LOCAL_FILES.binary, zip, onBytes, fetcher)
      fs.rmSync(binDir(), { recursive: true, force: true })
      fs.mkdirSync(binDir(), { recursive: true })
      try {
        await extractZip(zip, binDir())
      } finally {
        fs.rmSync(zip, { force: true })
      }
      if (!findCli(binDir())) throw new Error('o pacote do whisper.cpp não trouxe o whisper-cli')
    }
    if (!modelReady()) await download(LOCAL_FILES.model, modelPath(), onBytes, fetcher)
  }

  return run()
    .catch((error: unknown) => {
      lastError = error instanceof Error ? error.message : String(error)
    })
    .finally(() => {
      install = null
    })
}

interface WhisperToken {
  text?: string
  offsets?: { from?: number; to?: number }
  /** Tempo do alinhamento DTW, em centésimos de segundo (-1 quando ausente). */
  t_dtw?: number
}

interface WhisperJson {
  transcription?: Array<{ offsets?: { from?: number; to?: number }; text?: string; tokens?: WhisperToken[] }>
}

/** Marcações que não são fala: [Música], (risos), [BLANK_AUDIO]… */
const NON_SPEECH = /^\s*[[(].*[\])]\s*$/

/**
 * O DTW marca o token um pouco depois do início da fala (~0,2 s nos testes); o recuo compensa e
 * o ajuste pelos silêncios (`trimToSpeech`) corrige o que sobrar.
 */
const DTW_LEAD_SECONDS = 0.15

/**
 * Palavras de um segmento a partir dos tokens com DTW: token que começa com espaço abre palavra
 * nova, os outros (sílabas, pontuação) colam na anterior. O texto vem do segmento (os tokens
 * podem partir caracteres acentuados ao meio); o tempo, dos tokens.
 */
function wordsFromTokens(segment: NonNullable<WhisperJson['transcription']>[number]): TranscriptionWord[] | null {
  const timed: Array<{ text: string; start: number }> = []
  for (const token of segment.tokens ?? []) {
    const text = token.text ?? ''
    if (text.startsWith('[_') || token.t_dtw === undefined || token.t_dtw < 0) continue
    const start = Math.max(0, Math.round((token.t_dtw / 100 - DTW_LEAD_SECONDS) * 1000) / 1000)
    if (text.startsWith(' ') || timed.length === 0) timed.push({ text: text.trim(), start })
    else timed[timed.length - 1]!.text += text
  }
  if (timed.length === 0) return null
  const texts = (segment.text ?? '').trim().split(/\s+/).filter(Boolean)
  const segmentEnd = (segment.offsets?.to ?? 0) / 1000
  return timed.map((word, index) => {
    const next = timed[index + 1]
    const start = Math.max(word.start, index > 0 ? timed[index - 1]!.start : 0)
    return {
      text: texts.length === timed.length ? texts[index]! : word.text,
      start,
      end: Math.max(start, next ? next.start : Math.max(segmentEnd, start + 0.3))
    }
  })
}

/**
 * Converte o JSON do whisper-cli em palavras. Com tokens DTW (`-ojf -dtw`), usa o tempo de cada
 * token; sem eles (`-ml 1`), cada segmento já é uma palavra, com tempos em ms.
 */
export function parseWhisperJson(raw: string): TranscriptionWord[] {
  const parsed = JSON.parse(raw) as WhisperJson
  const words: TranscriptionWord[] = []
  for (const segment of parsed.transcription ?? []) {
    if (!segment.text?.trim() || NON_SPEECH.test(segment.text)) continue
    const fromTokens = wordsFromTokens(segment)
    if (fromTokens) words.push(...fromTokens)
    else {
      words.push({
        text: segment.text,
        start: (segment.offsets?.from ?? 0) / 1000,
        end: (segment.offsets?.to ?? 0) / 1000
      })
    }
  }
  return words
}

/** Predefinição de alinhamento DTW do whisper.cpp pelo nome do modelo (`ggml-small-q5_1.bin` → `small`). */
export function dtwPreset(model: string): string | null {
  const match = /ggml-(tiny|base|small|medium|large-v1|large-v2|large-v3-turbo|large-v3)(\.en)?[-.]/.exec(path.basename(model))
  return match ? `${match[1]}${match[2] ?? ''}` : null
}

/** Transcreve um WAV 16 kHz mono com o whisper-cli, uma palavra por segmento. */
export async function transcribeLocal(
  wav: string,
  language: string | undefined,
  audioSeconds: number
): Promise<TranscriptionWord[]> {
  const cli = cliPath()
  if (!cli || !modelReady()) throw new Error('motor local não instalado')
  const outBase = wav.replace(/\.wav$/, '')
  const threads = Math.max(1, Math.min(8, (os.availableParallelism?.() ?? os.cpus().length) - 1))
  const args = [
    '-m', modelPath(),
    '-f', wav,
    '-l', language || 'auto',
    '-t', String(threads),
    '-of', outBase,
    '-np'
  ]
  const preset = dtwPreset(modelPath())
  // DTW dá o tempo de cada token com bem mais precisão; sem predefinição, um segmento por palavra.
  if (preset) args.push('-ojf', '-dtw', preset, '-nfa')
  else args.push('-ml', '1', '-sow', '-oj')
  // CPU fraca leva algumas vezes a duração do áudio; teto generoso, com mínimo de 2 min.
  const timeoutMs = Math.max(120_000, audioSeconds * 6_000)

  await new Promise<void>((resolve, reject) => {
    const child = spawn(cli, args, { shell: false, cwd: path.dirname(cli), stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.stderr?.on('data', (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-2000)
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(`whisper.cpp falhou (${code ?? 'tempo esgotado'}): ${stderr.trim().slice(-300)}`))
    })
  })

  return parseWhisperJson(fs.readFileSync(`${outBase}.json`, 'utf8'))
}
