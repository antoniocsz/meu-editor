// Cliente HTTP compartilhado (web + mobile). Sem dependências externas.
export interface ApiClientOptions {
  baseUrl: string
  token?: string
  tenantId?: string
  /** Tempo máximo por request. Padrão: 30s. */
  timeoutMs?: number
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

function parseMessage(text: string): string {
  try {
    const parsed = JSON.parse(text) as { error?: unknown; message?: unknown }
    if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error
    if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message
  } catch {
    // resposta não-JSON: usa o texto como veio
  }
  return text.trim() || 'falha na requisição'
}

export function createApiClient(options: ApiClientOptions) {
  const timeoutMs = options.timeoutMs ?? 30_000

  const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    const headers: Record<string, string> = {
      ...(typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}),
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      ...(options.tenantId ? { 'x-tenant-id': options.tenantId } : {}),
      ...(init.headers as Record<string, string> | undefined)
    }

    let res: Response
    try {
      res = await fetch(`${options.baseUrl}${path}`, {
        ...init,
        headers,
        signal: init.signal ?? AbortSignal.timeout(timeoutMs)
      })
    } catch (error) {
      const aborted = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')
      throw new ApiError(
        0,
        aborted
          ? `tempo esgotado após ${Math.round(timeoutMs / 1000)}s — verifique se a API está rodando`
          : 'não foi possível falar com a API — verifique se ela está rodando'
      )
    }

    const text = await res.text()
    if (!res.ok) {
      let body: unknown = text
      try {
        body = JSON.parse(text)
      } catch {
        // mantém texto
      }
      throw new ApiError(res.status, parseMessage(text), body)
    }
    if (res.status === 204) return undefined as T
    return (text ? JSON.parse(text) : undefined) as T
  }

  return {
    request,
    get: <T>(path: string) => request<T>(path),
    post: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
    put: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
    patch: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
    upload: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', body: form })
  }
}
