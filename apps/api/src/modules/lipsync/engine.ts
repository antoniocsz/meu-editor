import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { MOUTH_SHAPES, type LipSyncEngineStatus, type MouthCue, type MouthShape } from '@saas/contracts'
import { dataRoot } from '../../storage'
import { download, extractZip, type Fetcher } from '../transcription/local-engine'

/**
 * Rhubarb Lip Sync 1.14.0 (MIT), build oficial para Windows, do GitHub do projeto. O download só
 * é aceito se tamanho e SHA-256 baterem.
 */
export const RHUBARB_FILE = {
  url: 'https://github.com/DanielSWolf/rhubarb-lip-sync/releases/download/v1.14.0/Rhubarb-Lip-Sync-1.14.0-Windows.zip',
  sha256: '62fa416a8d5e382a3828ee4bef358ce520d0b4cabdeaea75a7ac266d098d1fe3',
  bytes: 87_374_842,
  fileName: 'rhubarb.zip'
} as const

const engineRoot = () => path.join(dataRoot(), 'rhubarb')
const canDownload = () => process.platform === 'win32' && process.arch === 'x64'

function findExe(dir: string): string | null {
  if (!fs.existsSync(dir)) return null
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = findExe(full)
      if (found) return found
    } else if (entry.name === 'rhubarb.exe' || entry.name === 'rhubarb') {
      return full
    }
  }
  return null
}

/** `RHUBARB_BIN` aponta um Rhubarb já instalado (Linux/macOS ou outra versão). */
export function rhubarbPath(): string | null {
  if (process.env.RHUBARB_BIN) return fs.existsSync(process.env.RHUBARB_BIN) ? process.env.RHUBARB_BIN : null
  return findExe(path.join(engineRoot(), 'bin'))
}

let install: { progress: number } | null = null
let lastError: string | null = null

export function rhubarbStatus(): LipSyncEngineStatus {
  if (install) return { state: 'downloading', progress: install.progress, downloadBytes: RHUBARB_FILE.bytes }
  if (rhubarbPath()) return { state: 'ready', downloadBytes: 0 }
  if (!canDownload()) {
    return { state: 'unsupported', downloadBytes: 0, message: 'neste sistema, instale o Rhubarb e defina RHUBARB_BIN' }
  }
  if (lastError) return { state: 'error', downloadBytes: RHUBARB_FILE.bytes, message: lastError }
  return { state: 'missing', downloadBytes: RHUBARB_FILE.bytes }
}

/** Baixa e extrai o Rhubarb em segundo plano; idempotente. */
export function startRhubarbInstall(fetcher: Fetcher = (url) => fetch(url)): Promise<void> {
  if (install || rhubarbPath() || !canDownload()) return Promise.resolve()
  install = { progress: 0 }
  lastError = null
  let done = 0
  const run = async () => {
    fs.mkdirSync(engineRoot(), { recursive: true })
    const zip = path.join(engineRoot(), RHUBARB_FILE.fileName)
    await download(RHUBARB_FILE, zip, (bytes) => {
      done += bytes
      if (install) install.progress = Math.min(1, done / RHUBARB_FILE.bytes)
    }, fetcher)
    const bin = path.join(engineRoot(), 'bin')
    fs.rmSync(bin, { recursive: true, force: true })
    fs.mkdirSync(bin, { recursive: true })
    try {
      await extractZip(zip, bin)
    } finally {
      fs.rmSync(zip, { force: true })
    }
    if (!findExe(bin)) throw new Error('o pacote do Rhubarb não trouxe o rhubarb.exe')
  }
  return run()
    .catch((error: unknown) => {
      lastError = error instanceof Error ? error.message : String(error)
    })
    .finally(() => {
      install = null
    })
}

interface RhubarbJson {
  mouthCues?: Array<{ start?: number; end?: number; value?: string }>
}

/** Lê a saída JSON do Rhubarb; formatos desconhecidos viram repouso. */
export function parseRhubarb(output: string): MouthCue[] {
  const parsed = JSON.parse(output) as RhubarbJson
  return (parsed.mouthCues ?? []).flatMap((cue) => {
    if (typeof cue.start !== 'number' || typeof cue.end !== 'number' || cue.end <= cue.start) return []
    const shape = (MOUTH_SHAPES as readonly string[]).includes(cue.value ?? '') ? (cue.value as MouthShape) : 'X'
    return [{ start: cue.start, end: cue.end, shape }]
  })
}

/**
 * Roda o Rhubarb no WAV. O reconhecedor `phonetic` não depende de idioma (o padrão, PocketSphinx,
 * só entende inglês). A saída vai para arquivo: no Windows o stdout do Rhubarb troca a codificação.
 */
export function runRhubarb(wav: string, timeoutMs = 5 * 60_000): Promise<MouthCue[]> {
  const bin = rhubarbPath()
  if (!bin) return Promise.reject(new Error('Rhubarb não instalado'))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rhubarb-'))
  const output = path.join(dir, 'bocas.json')
  return new Promise<MouthCue[]>((resolve, reject) => {
    const child = spawn(bin, ['-f', 'json', '-r', 'phonetic', '--extendedShapes', 'GHX', '-q', '-o', output, wav], {
      shell: false,
      stdio: ['ignore', 'ignore', 'pipe']
    })
    let stderr = ''
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.stderr?.on('data', (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-1000)
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      try {
        if (code !== 0) throw new Error(`Rhubarb falhou (${code}): ${stderr.trim().slice(-200)}`)
        resolve(parseRhubarb(fs.readFileSync(output, 'utf8')))
      } catch (error) {
        reject(error)
      }
    })
  }).finally(() => fs.rmSync(dir, { recursive: true, force: true }))
}
