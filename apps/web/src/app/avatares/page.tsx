'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ImageIcon, Trash2, UserRound } from 'lucide-react'
import { VOICE_SAMPLE_LIMITS, type Asset, type Avatar } from '@saas/contracts'
import { VoiceRecorder } from '@/components/avatars/voice-recorder'
import { MouthsCard } from '@/components/avatars/mouths-card'
import { VoiceProviderCard } from '@/components/avatars/voice-provider-card'
import { useToast } from '@/components/toast'
import { api, errorMessage } from '@/lib/api'
import { useUndoableDelete } from '@/lib/use-undoable-delete'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldAction } from '@/components/ui/field'
import { FileInput } from '@/components/ui/file-input'
import { Input } from '@/components/ui/input'

const fileUrl = (assetId: string) => `/api/assets/${assetId}/file`

function spoken(seconds: number) {
  const whole = Math.round(seconds)
  if (whole < 60) return `${whole} s`
  return `${Math.floor(whole / 60)} min ${String(whole % 60).padStart(2, '0')} s`
}

function AvatarPicture({ avatar, className }: { avatar: Avatar; className?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center overflow-hidden rounded-full bg-muted', className)}>
      {avatar.imageAssetId ? (
        <img src={fileUrl(avatar.imageAssetId)} alt="" className="size-full object-cover" />
      ) : (
        <UserRound className="size-1/2 text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  )
}

export default function AvatarsPage() {
  const [avatars, setAvatars] = useState<Avatar[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [images, setImages] = useState<Asset[] | null>(null)
  const [busy, setBusy] = useState(false)
  const { remove: removeLater, isPending } = useUndoableDelete()
  const { toast } = useToast()

  const visible = avatars.filter((avatar) => !isPending(avatar.id))
  const selected = visible.find((avatar) => avatar.id === selectedId) ?? visible[0] ?? null
  const samples = selected?.voiceSamples.filter((sample) => !isPending(sample.assetId)) ?? []
  const voiceSeconds = samples.reduce((sum, sample) => sum + (sample.durationSeconds ?? 0), 0)
  const voiceGoal = VOICE_SAMPLE_LIMITS.recommendedTotalSeconds

  const load = useCallback(async () => {
    setAvatars(await api.get<Avatar[]>('/api/avatars'))
  }, [])

  useEffect(() => {
    load()
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false))
  }, [load])

  useEffect(() => {
    setName(selected?.name ?? '')
    setImages(null)
  }, [selected?.id, selected?.name])

  const replace = (avatar: Avatar) =>
    setAvatars((list) => list.map((item) => (item.id === avatar.id ? avatar : item)))

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!newName.trim()) return
    setCreating(true)
    setError(null)
    try {
      const avatar = await api.post<Avatar>('/api/avatars', { name: newName.trim() })
      setAvatars((list) => [...list, avatar])
      setSelectedId(avatar.id)
      setNewName('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  const patch = async (body: { name?: string; imageAssetId?: string | null }) => {
    if (!selected) return
    setError(null)
    try {
      replace(await api.patch<Avatar>(`/api/avatars/${selected.id}`, body))
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const saveName = () => {
    const trimmed = name.trim()
    if (!selected || !trimmed || trimmed === selected.name) {
      setName(selected?.name ?? '')
      return
    }
    void patch({ name: trimmed })
  }

  const showImages = async () => {
    setError(null)
    try {
      const [plain, thumbs] = await Promise.all([
        api.get<Asset[]>('/api/assets?kind=image'),
        api.get<Asset[]>('/api/assets?kind=thumbnail')
      ])
      setImages([...plain, ...thumbs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const uploadImage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const file = data.get('file')
    if (!(file instanceof File) || file.size === 0) {
      setError('Escolha uma imagem para enviar.')
      return
    }
    data.set('tags', 'avatar')
    setBusy(true)
    setError(null)
    try {
      const asset = await api.upload<Asset>('/api/assets', data)
      if (!asset.mime.startsWith('image/')) {
        setError('Este arquivo não é uma imagem. Ele ficou na Biblioteca, mas não foi usado no avatar.')
        return
      }
      await patch({ imageAssetId: asset.id })
      form.reset()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const saveSample = async (file: File, text: string | null = null) => {
    if (!selected) return false
    const data = new FormData()
    // O texto lido vem antes do arquivo (o servidor só vê os campos anteriores ao arquivo).
    if (text) data.set('text', text)
    data.set('file', file)
    setError(null)
    try {
      // Conversão no FFmpeg de até 5 min de áudio: dá folga ao tempo padrão do cliente.
      replace(await api.upload<Avatar>(`/api/avatars/${selected.id}/voice-samples`, data, { timeoutMs: 120_000 }))
      toast({ message: 'Gravação salva na voz do avatar.' })
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    }
  }

  const uploadSample = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const file = new FormData(form).get('file')
    if (!(file instanceof File) || file.size === 0) {
      setError('Escolha um arquivo de áudio para enviar.')
      return
    }
    setBusy(true)
    if (await saveSample(file)) form.reset()
    setBusy(false)
  }

  const removeSample = (assetId: string, label: string) => {
    if (!selected) return
    removeLater({
      id: assetId,
      url: `/api/avatars/${selected.id}/voice-samples/${assetId}`,
      message: `"${label}" apagada.`,
      onCommitted: load
    })
  }

  const removeAvatar = () => {
    if (!selected) return
    removeLater({
      id: selected.id,
      url: `/api/avatars/${selected.id}`,
      message: `Avatar "${selected.name}" removido. As gravações continuam na Biblioteca.`,
      onCommitted: load
    })
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Avatares</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Crie o personagem que aparece nos seus vídeos e grave a sua voz uma vez. A mesma voz e a
          mesma imagem ficam guardadas aqui para usar em todos os vídeos.
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="space-y-4">
          <form onSubmit={create} className="flex gap-2">
            <label htmlFor="new-avatar" className="sr-only">
              Nome do novo avatar
            </label>
            <Input
              id="new-avatar"
              value={newName}
              maxLength={80}
              placeholder="Nome do avatar"
              onChange={(event) => setNewName(event.target.value)}
            />
            <Button type="submit" disabled={creating || !newName.trim()}>
              Criar
            </Button>
          </form>

          {loading ? <div className="h-16 animate-pulse rounded-lg border bg-card" aria-hidden="true" /> : null}

          {!loading && visible.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              Nenhum avatar ainda. Dê um nome acima para criar o primeiro.
            </p>
          ) : null}

          <ul className="space-y-2">
            {visible.map((avatar) => {
              const seconds = avatar.voiceSamples.reduce((sum, sample) => sum + (sample.durationSeconds ?? 0), 0)
              return (
                <li key={avatar.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(avatar.id)}
                    aria-current={selected?.id === avatar.id ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border bg-card p-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                      selected?.id === avatar.id && 'border-primary bg-muted'
                    )}
                  >
                    <AvatarPicture avatar={avatar} className="size-10" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{avatar.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {avatar.voiceSamples.length === 0 ? 'Sem voz gravada' : `Voz: ${spoken(seconds)}`}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>

        {selected ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Personagem</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap items-start gap-5">
                  <AvatarPicture avatar={selected} className="size-24" />
                  <div className="min-w-64 flex-1 space-y-3">
                    <Field htmlFor="avatar-name" label="Nome">
                      <Input
                        id="avatar-name"
                        value={name}
                        maxLength={80}
                        onChange={(event) => setName(event.target.value)}
                        onBlur={saveName}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') event.currentTarget.blur()
                        }}
                      />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={showImages}>
                        <ImageIcon className="size-3.5" aria-hidden="true" />
                        Escolher da Biblioteca
                      </Button>
                      {selected.imageAssetId ? (
                        <Button type="button" variant="ghost" size="sm" onClick={() => void patch({ imageAssetId: null })}>
                          Tirar a imagem
                        </Button>
                      ) : null}
                      <Button type="button" variant="destructive" size="sm" onClick={removeAvatar}>
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Remover avatar
                      </Button>
                    </div>
                  </div>
                </div>

                {images ? (
                  images.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nenhuma imagem na Biblioteca ainda. Envie uma abaixo.
                    </p>
                  ) : (
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                      {images.map((image) => (
                        <button
                          key={image.id}
                          type="button"
                          title={image.name}
                          onClick={() => {
                            void patch({ imageAssetId: image.id })
                            setImages(null)
                          }}
                          className={cn(
                            'aspect-square overflow-hidden rounded-md border outline-none hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-ring',
                            image.id === selected.imageAssetId && 'ring-2 ring-primary'
                          )}
                        >
                          <img
                            src={fileUrl(image.id)}
                            alt={image.name}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        </button>
                      ))}
                    </div>
                  )
                ) : null}

                <form className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]" onSubmit={uploadImage}>
                  <Field htmlFor="avatar-image" label="Ou envie uma imagem nova" hint="PNG com fundo transparente fica melhor por cima do vídeo.">
                    <FileInput id="avatar-image" name="file" accept="image/*" />
                  </Field>
                  <FieldAction>
                    <Button type="submit" variant="outline" disabled={busy}>
                      Usar esta imagem
                    </Button>
                  </FieldAction>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Voz</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">
                      {voiceSeconds >= voiceGoal ? 'Voz pronta' : 'Voz gravada'}: {spoken(voiceSeconds)}
                    </span>
                    <span className="text-muted-foreground">meta: {spoken(voiceGoal)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, (voiceSeconds / voiceGoal) * 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {voiceSeconds >= voiceGoal
                      ? 'Já dá para clonar a voz. Mais gravações em tons diferentes deixam o resultado mais natural.'
                      : 'Grave em um lugar silencioso, sempre com o mesmo microfone. Um minuto de fala no total já basta.'}
                  </p>
                </div>

                <VoiceRecorder onSave={saveSample} disabled={busy} />

                <form className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]" onSubmit={uploadSample}>
                  <Field htmlFor="voice-file" label="Ou envie um áudio pronto" hint="Só a sua voz, sem música de fundo. MP3, WAV, M4A ou vídeo; até 5 minutos.">
                    <FileInput id="voice-file" name="file" accept="audio/*,video/*" />
                  </Field>
                  <FieldAction>
                    <Button type="submit" variant="outline" disabled={busy}>
                      {busy ? 'Enviando…' : 'Enviar áudio'}
                    </Button>
                  </FieldAction>
                </form>

                {samples.length > 0 ? (
                  <ul className="divide-y rounded-lg border">
                    {samples.map((sample) => (
                      <li key={sample.assetId} className="flex flex-wrap items-center gap-3 p-3">
                        <span className="min-w-40 flex-1">
                          <span className="block truncate text-sm font-medium">{sample.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {sample.durationSeconds ? spoken(sample.durationSeconds) : 'duração desconhecida'}
                          </span>
                        </span>
                        <audio controls preload="none" src={fileUrl(sample.assetId)} className="h-9 max-w-full" />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Apagar ${sample.name}`}
                          title="Apagar gravação"
                          onClick={() => removeSample(sample.assetId, sample.name)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </CardContent>
            </Card>

            <VoiceProviderCard avatar={selected} onChange={replace} onError={setError} />

            <MouthsCard avatar={selected} onChange={replace} onError={setError} />
          </div>
        ) : null}
      </div>
    </main>
  )
}
