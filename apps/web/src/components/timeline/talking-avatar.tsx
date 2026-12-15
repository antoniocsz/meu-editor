'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_AVATAR_DISPLAY,
  avatarBox,
  mouthAsset,
  shapeAt,
  type Avatar,
  type LipSyncResult,
  type MouthCue,
  type MouthShape,
  type Narration
} from '@saas/contracts'
import { api } from '@/lib/api'

/** Proporção das imagens das bocas, lida da imagem de repouso (o bonequinho pronto é 4:5). */
function useImageRatio(src: string | null) {
  const [ratio, setRatio] = useState({ width: 4, height: 5 })
  useEffect(() => {
    if (!src) return
    const image = new Image()
    image.onload = () => setRatio({ width: image.naturalWidth || 4, height: image.naturalHeight || 5 })
    image.src = src
  }, [src])
  return ratio
}

/**
 * Avatar falando na prévia: a boca de cada momento vem das marcas da fala que está tocando, na
 * mesma caixa que o render usa. Todas as bocas ficam carregadas e só a atual aparece, para a troca
 * não piscar.
 */
export function TalkingAvatar({
  narration,
  time,
  width,
  height
}: {
  narration: Narration
  time: number
  width: number
  height: number
}) {
  const [avatar, setAvatar] = useState<Avatar | null>(null)
  const [cues, setCues] = useState<Record<string, MouthCue[]>>({})

  useEffect(() => {
    if (!narration.avatarId) return
    let alive = true
    api
      .get<Avatar>(`/api/avatars/${narration.avatarId}`)
      .then((value) => alive && setAvatar(value))
      .catch(() => alive && setAvatar(null))
    return () => {
      alive = false
    }
  }, [narration.avatarId])

  const assetIds = useMemo(
    () => [...new Set(narration.lines.flatMap((line) => (line.assetId && line.duration > 0 ? [line.assetId] : [])))],
    [narration.lines]
  )
  useEffect(() => {
    let alive = true
    for (const id of assetIds) {
      if (cues[id]) continue
      api
        .get<LipSyncResult>(`/api/assets/${id}/mouth-cues`, { timeoutMs: 300_000 })
        .then((result) => alive && setCues((current) => ({ ...current, [id]: result.cues })))
        .catch(() => undefined)
    }
    return () => {
      alive = false
    }
  }, [assetIds, cues])

  const rest = avatar ? mouthAsset(avatar.mouths, 'X') : null
  const ratio = useImageRatio(rest ? `/api/assets/${rest}/file` : null)
  if (!avatar || !rest) return null

  const line = narration.lines.find(
    (item) => item.assetId && time >= item.start && time < item.start + item.duration
  )
  const shape: MouthShape = line?.assetId ? shapeAt(cues[line.assetId] ?? [], time - line.start) : 'X'
  const current = mouthAsset(avatar.mouths, shape) ?? rest
  const box = avatarBox(narration.display ?? DEFAULT_AVATAR_DISPLAY, { width, height }, ratio)
  const images = [...new Set(Object.values(avatar.mouths))]

  return (
    <div
      className="pointer-events-none absolute"
      style={{
        left: `${(box.x / width) * 100}%`,
        top: `${(box.y / height) * 100}%`,
        width: `${(box.width / width) * 100}%`,
        height: `${(box.height / height) * 100}%`
      }}
      aria-hidden="true"
    >
      {images.map((id) => (
        <img
          key={id}
          src={`/api/assets/${id}/file`}
          alt=""
          className="absolute inset-0 size-full object-fill"
          style={{ visibility: id === current ? 'visible' : 'hidden' }}
        />
      ))}
    </div>
  )
}
