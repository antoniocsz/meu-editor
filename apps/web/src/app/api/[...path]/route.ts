import http from 'node:http'
import { Readable } from 'node:stream'
import type { ReadableStream as NodeReadableStream } from 'node:stream/web'

/**
 * Proxy `/api/*` → API local. Substitui o `rewrites()` do next.config: o destino do rewrite fica
 * gravado no build (porta 3000), e o app desktop escolhe uma porta livre a cada abertura. Aqui a
 * porta vem de `API_URL` em tempo de execução.
 *
 * `node:http` em vez de `fetch`: sem timeout de cabeçalho (gerar imagem leva até 6 min) e com
 * streaming nos dois sentidos (upload multipart, Range de vídeo).
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host'
])

function apiBase() {
  return process.env.API_URL ?? 'http://127.0.0.1:3000'
}

function unavailable() {
  return Response.json(
    {
      error:
        'Não foi possível falar com o serviço local. Se o app acabou de abrir, espere alguns segundos e tente de novo.'
    },
    { status: 502 }
  )
}

function proxy(request: Request): Promise<Response> {
  const incoming = new URL(request.url)
  const target = new URL(`${incoming.pathname}${incoming.search}`, apiBase())

  const headers: Record<string, string> = {}
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key)) headers[key] = value
  })

  return new Promise((resolve) => {
    const upstream = http.request(target, { method: request.method, headers }, (res) => {
      const responseHeaders = new Headers()
      for (const [key, value] of Object.entries(res.headers)) {
        if (value === undefined || HOP_BY_HOP.has(key)) continue
        for (const item of Array.isArray(value) ? value : [value]) responseHeaders.append(key, item)
      }
      const status = res.statusCode ?? 502
      const empty = request.method === 'HEAD' || status === 204 || status === 304
      if (empty) res.resume()
      resolve(
        new Response(empty ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>), {
          status,
          statusText: res.statusMessage ?? '',
          headers: responseHeaders
        })
      )
    })

    upstream.on('error', () => resolve(unavailable()))
    // Usuário saiu da página ou cancelou: não deixa a requisição pendurada na API.
    request.signal.addEventListener('abort', () => upstream.destroy())

    if (request.body) {
      Readable.fromWeb(request.body as NodeReadableStream<Uint8Array>)
        .on('error', () => upstream.destroy())
        .pipe(upstream)
    } else {
      upstream.end()
    }
  })
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
  proxy as HEAD,
  proxy as OPTIONS
}
