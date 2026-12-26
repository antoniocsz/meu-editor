import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { displayFor, narrationSpeakers, speakerOf, splitSpeaker, visibleCast, type Narration } from '@saas/contracts'
import { buildApp } from '../../server'
import { openDb, type Db } from '../../storage'

describe('video api', () => {
  let app: FastifyInstance
  let db: Db
  let contentId: string

  beforeAll(async () => {
    db = openDb(':memory:')
    app = buildApp({ db })
    await app.ready()

    const at = new Date().toISOString()
    const insert = db.prepare(
      `INSERT INTO assets (id, content_id, name, kind, mime, size, width, height, duration_seconds, tags_json, file_name, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    insert.run('a1', null, 'Vídeo 1', 'video', 'video/mp4', 10, 1080, 1920, 10, '[]', 'a1.mp4', at, at)
    insert.run('a2', null, 'Vídeo 2', 'video', 'video/mp4', 10, 1080, 1920, 10, '[]', 'a2.mp4', at, at)
    insert.run('audio1', null, 'Música', 'audio', 'audio/mpeg', 10, null, null, 30, '[]', 'audio1.mp3', at, at)
    const brand = await app.inject({ method: 'POST', url: '/api/brands', payload: { name: 'B' } })
    const product = await app.inject({
      method: 'POST',
      url: '/api/products',
      payload: { brandId: brand.json().id, name: 'P' }
    })
    const campaign = await app.inject({
      method: 'POST',
      url: '/api/campaigns',
      payload: { productId: product.json().id, name: 'C' }
    })
    const content = await app.inject({
      method: 'POST',
      url: '/api/contents',
      payload: { campaignId: campaign.json().id, title: 'Vídeo', format: 'video' }
    })
    contentId = content.json().id
  })

  afterAll(async () => {
    await app.close()
  })

  it('guarda o estilo das legendas e as palavras com tempo', async () => {
    const empty = await app.inject({ method: 'GET', url: `/api/contents/${contentId}/video` })
    expect(empty.json().captionStyle).toEqual({ preset: 'box', color: '#F5B23D' })

    const payload = {
      clips: [],
      captions: [
        { id: 'w1', text: 'Olá mundo', start: 0, end: 1, words: [{ text: 'Olá', start: 0, end: 0.4 }, { text: 'mundo', start: 0.4, end: 1 }] }
      ],
      overlays: [],
      captionStyle: { preset: 'highlight', color: '#22D3EE' }
    }
    const res = await app.inject({ method: 'PUT', url: `/api/contents/${contentId}/video`, payload })
    expect(res.statusCode).toBe(200)
    expect(res.json().captionStyle).toEqual({ preset: 'highlight', color: '#22D3EE' })
    expect(res.json().captions[0].words).toHaveLength(2)

    const invalid = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload: { ...payload, captionStyle: { preset: 'highlight', color: 'amarelo' } }
    })
    expect(invalid.statusCode).toBe(400)
    const unknown = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload: { ...payload, captionStyle: { preset: 'neon', color: '#FFFFFF' } }
    })
    expect(unknown.statusCode).toBe(400)
  })

  it('retorna projeto vazio por padrão', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/contents/${contentId}/video` })
    expect(res.statusCode).toBe(200)
    expect(res.json().clips).toEqual([])
    expect(res.json().width).toBe(1080)
  })

  it('salva e recupera timeline', async () => {
    const payload = {
      clips: [
        { id: 'c1', assetId: 'a1', name: 'Cena 1', trimStart: 0, trimEnd: 5, volume: 1 },
        { id: 'c2', assetId: 'a2', name: 'Cena 2', trimStart: 2, trimEnd: 8, volume: 0.8 }
      ],
      captions: [{ id: 'cap1', text: 'Olá', start: 0, end: 2 }],
      overlays: [{ id: 'o1', text: 'CTA', start: 4, end: 6, position: 'bottom' }],
      audioAssetId: null,
      audioVolume: 1
    }
    const res = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().clips).toHaveLength(2)

    const get = await app.inject({ method: 'GET', url: `/api/contents/${contentId}/video` })
    expect(get.json().captions[0].text).toBe('Olá')
  })

  it('rejeita trim inválido com detalhe por campo', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload: {
        clips: [{ id: 'c1', assetId: 'a1', name: 'Cena', trimStart: 5, trimEnd: 2, volume: 1 }],
        captions: [],
        overlays: []
      }
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().details[0].field).toBe('clips[0].trimEnd')
  })

  it('rejeita ids duplicados, asset inexistente e áudio inválido', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload: {
        clips: [
          { id: 'dup', assetId: 'a1', name: 'A', trimStart: 0, trimEnd: 2, volume: 1 },
          { id: 'dup', assetId: 'nao-existe', name: 'B', trimStart: 0, trimEnd: 2, volume: 1 }
        ],
        captions: [{ id: 'cap', text: 'x', start: 5, end: 2 }],
        overlays: [],
        audioAssetId: 'a1'
      }
    })
    expect(res.statusCode).toBe(400)
    const fields = (res.json().details as Array<{ field: string }>).map((item) => item.field)
    expect(fields).toContain('clips')
    expect(fields).toContain('clips[1].assetId')
    expect(fields).toContain('captions[0].end')
    expect(fields).toContain('audioAssetId')
  })

  it('rejeita clipe que excede a duração do vídeo', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload: {
        clips: [{ id: 'c1', assetId: 'a2', name: 'Longo', trimStart: 0, trimEnd: 99, volume: 1 }],
        captions: [],
        overlays: []
      }
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().details[0].field).toBe('clips[0].trimEnd')
  })

  it('aceita áudio válido', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: `/api/contents/${contentId}/video`,
      payload: {
        clips: [{ id: 'c1', assetId: 'a1', name: 'Cena', trimStart: 0, trimEnd: 2, volume: 1 }],
        captions: [],
        overlays: [],
        audioAssetId: 'audio1'
      }
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().audioAssetId).toBe('audio1')
  })

  it('guarda o avatar de cada fala e, se ele for apagado, a fala volta para o principal', async () => {
    const create = async (name: string) =>
      (await app.inject({ method: 'POST', url: '/api/avatars', payload: { name } })).json() as { id: string }
    const tonho = await create('Tonho')
    const miih = await create('Miih')
    const narration: Narration = {
      avatarId: tonho.id,
      volume: 1,
      lines: [
        { id: 'l1', text: 'Oi', assetId: 'audio1', start: 0, duration: 1 },
        { id: 'l2', text: 'Oi!', assetId: 'audio1', start: 1.3, duration: 1, avatarId: miih.id }
      ],
      display: { show: true, position: 'bottom-right', size: 0.3 },
      cast: [{ avatarId: miih.id, display: { show: true, position: 'bottom', size: 0.25 } }]
    }
    const put = await app.inject({ method: 'PUT', url: `/api/contents/${contentId}/video`, payload: { clips: [], captions: [], overlays: [], narration } })
    expect(put.statusCode).toBe(200)
    const saved = (await app.inject({ method: 'GET', url: `/api/contents/${contentId}/video` })).json()
    expect(saved.narration.lines.map((line: { avatarId?: string }) => line.avatarId)).toEqual([undefined, miih.id])
    expect(saved.narration.cast).toHaveLength(1)

    await app.inject({ method: 'DELETE', url: `/api/avatars/${miih.id}` })
    const after = (await app.inject({ method: 'GET', url: `/api/contents/${contentId}/video` })).json()
    expect(after.narration.lines.every((line: { avatarId?: string }) => line.avatarId === undefined)).toBe(true)
    expect(after.narration.cast).toEqual([])
    expect(after.narration.avatarId).toBe(tonho.id)
  })

  it('404 para conteúdo inexistente', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/contents/nao-existe/video' })
    expect(res.statusCode).toBe(404)
  })
})

describe('elenco da narração', () => {
  const line = (id: string, avatarId?: string) => ({ id, text: id, assetId: 'x', start: 0, duration: 1, ...(avatarId ? { avatarId } : {}) })

  it('narração antiga (sem avatar por fala) continua com um avatar só', () => {
    const old: Narration = { avatarId: 'a', volume: 1, lines: [line('1'), line('2')], display: { show: true, position: 'center', size: 0.5 } }
    expect(narrationSpeakers(old)).toEqual(['a'])
    expect(old.lines.map((item) => speakerOf(old, item))).toEqual(['a', 'a'])
    expect(visibleCast(old)).toEqual([{ avatarId: 'a', display: old.display, phase: 0 }])
  })

  it('o segundo avatar vai para o canto livre, do tamanho do principal, e o cast manda', () => {
    const narration: Narration = {
      avatarId: 'a',
      volume: 1,
      lines: [line('1'), line('2', 'b'), line('3', 'c'), line('4', 'b')],
      display: { show: true, position: 'bottom-right', size: 0.3 }
    }
    expect(narrationSpeakers(narration)).toEqual(['a', 'b', 'c'])
    expect(displayFor(narration, 'b')).toEqual({ show: true, position: 'bottom-left', size: 0.3 })
    expect(displayFor(narration, 'c')).toEqual({ show: true, position: 'bottom', size: 0.3 })
    const hidden = { ...narration, cast: [{ avatarId: 'c', display: { show: false, position: 'center' as const, size: 0.2 } }] }
    expect(visibleCast(hidden).map((member) => member.avatarId)).toEqual(['a', 'b'])
    // Sem o principal na tela, ninguém aparece por padrão.
    const noDisplay = { ...narration }
    delete noDisplay.display
    expect(visibleCast(noDisplay)).toEqual([])
  })

  it('roteiro em diálogo: o nome antes dos dois-pontos escolhe o avatar', () => {
    const avatars = [
      { id: 't', name: 'Tonho Santana' },
      { id: 'm', name: 'Miih' }
    ]
    expect(splitSpeaker('Tonho: Oi, tudo bem?', avatars)).toEqual({ avatarId: 't', text: 'Oi, tudo bem?' })
    expect(splitSpeaker('  MIIH :  Tudo! E você?', avatars)).toEqual({ avatarId: 'm', text: 'Tudo! E você?' })
    expect(splitSpeaker('**Tonho Santana:** Bora.', avatars)).toEqual({ avatarId: 't', text: 'Bora.' })
    expect(splitSpeaker('Dica: anote tudo.', avatars)).toBeNull()
    expect(splitSpeaker('Sem nome nenhum.', avatars)).toBeNull()
  })
})
