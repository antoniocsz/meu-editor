import fs from 'node:fs'
import path from 'node:path'
import { app, safeStorage } from 'electron'

/** Chaves que a tela de Configurações pode definir; viram variáveis de ambiente da API. */
export const SECRET_NAMES = ['OPENAI_API_KEY', 'OPENROUTER_API_KEY', 'ELEVENLABS_API_KEY'] as const

export type SecretName = (typeof SECRET_NAMES)[number]

const MAX_LENGTH = 1000

const secretsFile = () => path.join(app.getPath('userData'), 'secrets.json')

export function isSecretName(value: unknown): value is SecretName {
  return typeof value === 'string' && (SECRET_NAMES as readonly string[]).includes(value)
}

/** Arquivo guarda só o texto cifrado (base64) pelo `safeStorage` — DPAPI no Windows. */
function readStore(): Partial<Record<SecretName, string>> {
  try {
    const parsed = JSON.parse(fs.readFileSync(secretsFile(), 'utf8')) as Record<string, unknown>
    const store: Partial<Record<SecretName, string>> = {}
    for (const name of SECRET_NAMES) {
      const value = parsed[name]
      if (typeof value === 'string') store[name] = value
    }
    return store
  } catch {
    return {}
  }
}

function writeStore(store: Partial<Record<SecretName, string>>) {
  fs.mkdirSync(path.dirname(secretsFile()), { recursive: true })
  fs.writeFileSync(secretsFile(), JSON.stringify(store, null, 2), { mode: 0o600 })
}

/** Variáveis de ambiente para a API. Uma chave que não decifra (outro usuário/máquina) é ignorada. */
export function loadSecretsEnv(): Record<string, string> {
  if (!safeStorage.isEncryptionAvailable()) return {}
  const env: Record<string, string> = {}
  for (const [name, encrypted] of Object.entries(readStore())) {
    try {
      env[name] = safeStorage.decryptString(Buffer.from(encrypted, 'base64'))
    } catch {
      // ignorada: a tela mostra a chave como não configurada
    }
  }
  return env
}

/** O que a interface pode saber: se cada chave existe. O valor nunca sai do processo principal. */
export function secretsStatus() {
  const env = loadSecretsEnv()
  return {
    encryptionAvailable: safeStorage.isEncryptionAvailable(),
    keys: Object.fromEntries(SECRET_NAMES.map((name) => [name, Boolean(env[name])])) as Record<
      SecretName,
      boolean
    >
  }
}

/** Grava (ou remove, com `null`/vazio) uma chave. Sem criptografia do sistema, recusa. */
export function setSecret(name: SecretName, value: string | null) {
  const store = readStore()
  const trimmed = value?.trim() ?? ''
  if (!trimmed) {
    delete store[name]
    writeStore(store)
    return
  }
  if (trimmed.length > MAX_LENGTH || /\s/.test(trimmed)) {
    throw new Error('A chave parece inválida: confira se copiou só a chave, sem espaços.')
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('A criptografia do sistema não está disponível; a chave não foi salva.')
  }
  store[name] = safeStorage.encryptString(trimmed).toString('base64')
  writeStore(store)
}
