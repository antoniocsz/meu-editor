import type { FastifyInstance } from 'fastify'
import { fileTypeFromBuffer } from 'file-type'
import {
  ASSET_KINDS,
  AssetPatchSchema,
  avatarStyle,
  avatarStyleCredit,
  type AssetCredit,
  type AssetKind,
  type AssetPatch
} from '@saas/contracts'
import type { Db } from '../../storage'
import {
  assetFilePath,
  assetFileSize,
  createAssetStream,
  removeAssetFile,
  saveAssetBuffer
} from '../../storage'
import { readAssetMetadata } from './metadata'
import {
  createAsset,
  deleteAsset,
  getAsset,
  getAssetFile,
  inferKind,
  listAssets,
  updateAsset
} from './repository'

export const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/wav',
  'audio/vnd.wave',
  'audio/ogg',
  'audio/webm',
  'application/pdf'
])

const PREVIEWABLE = /^(image|video|audio)\//i

const listQuerySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    kind: { type: 'string' },
    tag: { type: 'string' },
    contentId: { type: 'string' },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
    offset: { type: 'integer', minimum: 0 }
  }
}

type IdParams = { id: string }

/**
 * Lê um cabeçalho `Range: bytes=a-b` (uma faixa só; `a-`, `-n` também). Devolve a faixa com
 * fim inclusivo, `'invalid'` quando não cabe no arquivo, ou `null` sem cabeçalho/formato
 * reconhecido (aí a resposta é o arquivo inteiro).
 */
export function parseByteRange(
  header: string | undefined,
  size: number
): { start: number; end: number } | 'invalid' | null {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/)
  if (!match || (match[1] === '' && match[2] === '')) return null
  let start: number
  let end: number
  if (match[1] === '') {
    const suffix = Number(match[2])
    if (suffix === 0) return 'invalid'
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
  }
  if (start >= size || start > end) return 'invalid'
  return { start, end }
}

function field(fields: Record<string, unknown>, key: string) {
  const raw = fields[key] as { value?: unknown } | undefined
  return raw && typeof raw.value === 'string' ? raw.value : undefined
}

export function registerAssetsRoutes(app: FastifyInstance, db: Db) {
  app.get<{
    Querystring: { kind?: string; tag?: string; contentId?: string; limit?: number; offset?: number }
  }>(
    '/api/assets',
    { schema: { querystring: listQuerySchema } },
    async (req) => listAssets(db, req.query)
  )

  app.get<{ Params: IdParams }>('/api/assets/:id', async (req) => getAsset(db, req.params.id))

  app.get<{ Params: IdParams }>('/api/assets/:id/file', async (req, reply) => {
    const asset = getAsset(db, req.params.id)
    reply.type(asset.mime)
    reply.header('x-content-type-options', 'nosniff')
    reply.header(
      'content-disposition',
      `${PREVIEWABLE.test(asset.mime) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(asset.name)}`
    )
    if (asset.mime === 'image/svg+xml') {
      reply.header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'")
    }
    // Range permite ao <video> buscar um ponto do arquivo (cortes, clique na linha do tempo)
    // sem baixar tudo; sem ele o navegador não consegue mudar o currentTime.
    const fileName = getAssetFile(db, req.params.id)
    const size = assetFileSize(fileName)
    reply.header('accept-ranges', 'bytes')
    const range = parseByteRange(req.headers.range, size)
    if (range === 'invalid') {
      reply.code(416).header('content-range', `bytes */${size}`)
      return reply.send()
    }
    if (range) {
      reply
        .code(206)
        .header('content-range', `bytes ${range.start}-${range.end}/${size}`)
        .header('content-length', range.end - range.start + 1)
      return reply.send(createAssetStream(fileName, range))
    }
    reply.header('content-length', size)
    return reply.send(createAssetStream(fileName))
  })

  app.post('/api/assets', async (req, reply) => {
    const data = await req.file()
    if (!data) {
      reply.code(400)
      return { error: 'arquivo obrigatório' }
    }

    const buffer = await data.toBuffer()
    const fields = data.fields as Record<string, unknown>
    const rawKind = field(fields, 'kind')
    if (rawKind && !ASSET_KINDS.includes(rawKind as AssetKind)) {
      reply.code(400)
      return { error: `kind inválido: ${rawKind}` }
    }

    // Nunca confie no MIME declarado: detecta o tipo real pelos bytes.
    const detected = await fileTypeFromBuffer(buffer)
    if (!detected || !ALLOWED_MIMES.has(detected.mime)) {
      reply.code(415)
      return {
        error: `tipo de arquivo não permitido: ${detected?.mime ?? 'desconhecido'} (envie imagem, vídeo, áudio ou PDF)`
      }
    }
    if (detected.mime.startsWith('image/') && rawKind === 'document') {
      reply.code(415)
      return { error: 'kind documento não combina com imagem' }
    }
    if (rawKind === 'thumbnail' && !detected.mime.startsWith('image/')) {
      reply.code(415)
      return { error: 'thumbnail precisa ser imagem' }
    }
    // Crédito só de origem conhecida: o servidor monta a partir da própria tabela de estilos.
    const creditField = field(fields, 'credit')
    let credit: AssetCredit | null = null
    if (creditField) {
      const style = creditField.startsWith('dicebear:') ? avatarStyle(creditField.slice('dicebear:'.length)) : null
      if (!style) {
        reply.code(400)
        return { error: `crédito desconhecido: ${creditField}` }
      }
      credit = avatarStyleCredit(style)
    }
    const tags = String(field(fields, 'tags') ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)

    const saved = saveAssetBuffer(buffer, data.filename)
    try {
      const metadata = await readAssetMetadata(assetFilePath(saved.fileName), buffer, detected.mime)
      const asset = createAsset(db, {
        contentId: field(fields, 'contentId') ?? null,
        name: field(fields, 'name') ?? data.filename,
        kind:
          rawKind === 'thumbnail' && detected.mime.startsWith('image/')
            ? 'thumbnail'
            : inferKind(detected.mime),
        mime: detected.mime,
        size: saved.size,
        width: metadata.width,
        height: metadata.height,
        durationSeconds: metadata.durationSeconds,
        tags,
        credit,
        fileName: saved.fileName
      })
      reply.code(201)
      return asset
    } catch (err) {
      removeAssetFile(saved.fileName)
      throw err
    }
  })

  app.patch<{ Params: IdParams; Body: AssetPatch }>(
    '/api/assets/:id',
    { schema: { body: AssetPatchSchema } },
    async (req) => updateAsset(db, req.params.id, req.body)
  )

  app.delete<{ Params: IdParams }>('/api/assets/:id', async (req, reply) => {
    const fileName = deleteAsset(db, req.params.id)
    removeAssetFile(fileName)
    reply.code(204)
  })
}
