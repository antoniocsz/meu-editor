// Cliente HTTP compartilhado (web + mobile). Sem dependências externas.
export interface ApiClientOptions {
  baseUrl: string
  token?: string
  tenantId?: string
  /** Tempo máximo por request. Padrão: 30s. */
  timeoutMs?: number
}

/** Ajuste por chamada; sem `timeoutMs`, vale o timeout do cliente (30s). */
export interface ApiRequestOptions {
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
  const defaultTimeoutMs = options.timeoutMs ?? 30_000

  const request = async <T>(
    path: string,
    init: RequestInit = {},
    requestOptions: ApiRequestOptions = {}
  ): Promise<T> => {
    // Pior caso do estúdio: agente (180s) + provider de imagem (180s) = 360s.
    // Só as chamadas longas pedem `timeoutMs`; o resto continua nos 30s.
    const timeoutMs = requestOptions.timeoutMs ?? defaultTimeoutMs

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
    get: <T>(path: string, requestOptions?: ApiRequestOptions) =>
      request<T>(path, {}, requestOptions),
    post: <T>(path: string, body?: unknown, requestOptions?: ApiRequestOptions) =>
      request<T>(path, { method: 'POST', body: JSON.stringify(body) }, requestOptions),
    put: <T>(path: string, body?: unknown, requestOptions?: ApiRequestOptions) =>
      request<T>(path, { method: 'PUT', body: JSON.stringify(body) }, requestOptions),
    patch: <T>(path: string, body?: unknown, requestOptions?: ApiRequestOptions) =>
      request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }, requestOptions),
    delete: <T>(path: string, requestOptions?: ApiRequestOptions) =>
      request<T>(path, { method: 'DELETE' }, requestOptions),
    upload: <T>(path: string, form: FormData, requestOptions?: ApiRequestOptions) =>
      request<T>(path, { method: 'POST', body: form }, requestOptions)
  }
}
