'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  avatarBox,
  blinkTimeline,
  blinkingAt,
  mouthAsset,
  mouthTimeline,
  shapeAt,
  type Avatar,
  type LipSyncResult,
  type MouthCue,
  type AvatarDisplay,
  type MouthShape,
  type NarrationLine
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
 * Avatar falando na prévia: a boca de cada momento vem das marcas da fala dele que está tocando, na
 * mesma caixa que o render usa (nas falas dos outros avatares, fica em repouso). Todas as bocas
 * ficam carregadas e só a atual aparece, para a troca não piscar.
 */
export function TalkingAvatar({
  avatarId,
  display,
  lines,
  phase,
  time,
  width,
  height
}: {
  avatarId: string
  display: AvatarDisplay
  /** Só as falas deste avatar. */
  lines: NarrationLine[]
  /** Posição no elenco: desencontra as piscadas, como no render. */
  phase: number
  time: number
  width: number
  height: number
}) {
  const [avatar, setAvatar] = useState<Avatar | null>(null)
  const [cues, setCues] = useState<Record<string, MouthCue[]>>({})

  useEffect(() => {
    let alive = true
    api
      .get<Avatar>(`/api/avatars/${avatarId}`)
      .then((value) => alive && setAvatar(value))
      .catch(() => alive && setAvatar(null))
    return () => {
      alive = false
    }
  }, [avatarId])

  const assetIds = useMemo(
    () => [...new Set(lines.flatMap((line) => (line.assetId && line.duration > 0 ? [line.assetId] : [])))],
    [lines]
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

  // Piscadas pela mesma conta do render: a linha do tempo da boca diz onde estão as pausas.
  const blinkAsset = avatar?.blinkAssetId ?? null
  const blinks = useMemo(() => {
    if (!blinkAsset) return []
    const timed = lines.flatMap((line) =>
      line.assetId && line.duration > 0
        ? [{ start: line.start, duration: line.duration, cues: cues[line.assetId] ?? [] }]
        : []
    )
    const end = timed.reduce((max, line) => Math.max(max, line.start + line.duration), 0)
    // O fim do vídeo não muda onde cada piscada cai; basta cobrir bem além do que toca.
    const horizon = Math.max(end, 3600)
    return blinkTimeline(mouthTimeline(timed, horizon), horizon, phase)
  }, [blinkAsset, lines, cues, phase])

  const rest = avatar ? mouthAsset(avatar.mouths, 'X') : null
  const ratio = useImageRatio(rest ? `/api/assets/${rest}/file` : null)
  if (!avatar || !rest) return null

  const line = lines.find(
    (item) => item.assetId && time >= item.start && time < item.start + item.duration
  )
  const shape: MouthShape = line?.assetId ? shapeAt(cues[line.assetId] ?? [], time - line.start) : 'X'
  const current = (blinkAsset && blinkingAt(blinks, time) ? blinkAsset : mouthAsset(avatar.mouths, shape)) ?? rest
  const box = avatarBox(display, { width, height }, ratio)
  const images = [...new Set([...Object.values(avatar.mouths), ...(blinkAsset ? [blinkAsset] : [])])]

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
