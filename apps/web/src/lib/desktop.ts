/** Nomes que o app desktop aceita guardar (ver `apps/desktop/src/secrets.ts`). */
export type DesktopSecretName = 'OPENAI_API_KEY' | 'OPENROUTER_API_KEY' | 'ELEVENLABS_API_KEY'

export interface DesktopSecretsStatus {
  encryptionAvailable: boolean
  keys: Record<DesktopSecretName, boolean>
}

/** Ponte exposta pelo preload do Electron; não existe no navegador comum. */
export interface DesktopBridge {
  secrets: {
    status: () => Promise<DesktopSecretsStatus>
    set: (name: DesktopSecretName, value: string) => Promise<DesktopSecretsStatus>
    remove: (name: DesktopSecretName) => Promise<DesktopSecretsStatus>
  }
}

declare global {
  interface Window {
    meuEditorDesktop?: DesktopBridge
  }
}

export function desktopBridge(): DesktopBridge | null {
  return typeof window === 'undefined' ? null : (window.meuEditorDesktop ?? null)
}

/** Erro do IPC vem como "Error invoking remote method '…': Error: mensagem" — fica só a mensagem. */
export function desktopErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
