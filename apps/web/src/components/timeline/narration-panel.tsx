'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  REQUIRED_MOUTHS,
  NARRATION_GAP_SECONDS,
  type AvatarDisplay,
  type AvatarPosition,
  displayFor,
  lineEnd,
  motionOn,
  narrationSpeakers,
  sequenceLines,
  speakerOf,
  splitSpeaker,
  type Avatar,
  type Narration,
  type NarrationLine,
  type Scene,
  type Script,
  type SpeechProviderInfo,
  type SpeechResult,
  type VideoCaption
} from '@saas/contracts'
import { Captions, ListOrdered, Loader2, MessagesSquare, Mic, MicVocal, Play, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { VoiceRecorder } from '@/components/avatars/voice-recorder'
import { FieldLabel } from '@/components/field-hint'
import { api, errorMessage } from '@/lib/api'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'

const uid = () => Math.random().toString(36).slice(2, 10)

const POSITION_ITEMS: Array<{ value: AvatarPosition; label: string }> = [
  { value: 'bottom-right', label: 'Embaixo à direita' },
  { value: 'bottom-left', label: 'Embaixo à esquerda' },
  { value: 'bottom', label: 'Embaixo no centro' },
  { value: 'center', label: 'No centro' }
]

/** Gerar uma fala clona a voz na primeira vez: pode levar alguns minutos. */
const SPEAK_TIMEOUT_MS = 5 * 60 * 1000

/** Fala longa vira legendas de até ~7 palavras, com o tempo dividido pelo tamanho de cada pedaço. */
const CAPTION_WORDS = 7

type LineStatus = 'empty' | 'stale' | 'recorded' | 'cloned'

function statusOf(line: NarrationLine): LineStatus {
  if (!line.assetId) return 'empty'
  if ((line.spokenText ?? line.text).trim() !== line.text.trim()) return 'stale'
  return line.source === 'cloned' ? 'cloned' : 'recorded'
}

const STATUS: Record<LineStatus, { label: string; tone: string }> = {
  empty: { label: 'Sem áudio', tone: 'bg-muted text-muted-foreground' },
  stale: { label: 'Texto mudou', tone: 'bg-warning-soft text-warning-foreground' },
  recorded: { label: 'Sua gravação', tone: 'bg-success-soft text-success-foreground' },
  cloned: { label: 'Voz clonada', tone: 'bg-info-soft text-info-foreground' }
}

/** Parágrafos do roteiro; parágrafo longo é quebrado nas frases. */
export function splitScript(text: string): string[] {
  return text
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .flatMap((paragraph) => {
      if (paragraph.length <= 240) return [paragraph]
      const sentences = paragraph.match(/[^.!?…]+[.!?…]+["”')]*\s*|[^.!?…]+$/g) ?? [paragraph]
      const chunks: string[] = []
      for (const sentence of sentences.map((item) => item.trim()).filter(Boolean)) {
        const last = chunks.at(-1)
        if (last && last.length + sentence.length < 200) chunks[chunks.length - 1] = `${last} ${sentence}`
        else chunks.push(sentence)
      }
      return chunks
    })
}

/**
 * Texto do roteiro em falas, com quem fala: "Tonho: …" escolhe o avatar Tonho. Parágrafo sem nome
 * continua com quem falava antes (num roteiro sem nomes, tudo fica com o avatar principal).
 */
export function dialogueLines(
  paragraphs: string[],
  avatars: ReadonlyArray<{ id: string; name: string }>
): Array<{ text: string; avatarId: string | null }> {
  let speaker: string | null = null
  return paragraphs.flatMap((paragraph) => {
    const found = splitSpeaker(paragraph, avatars)
    if (found) speaker = found.avatarId
    const owner = speaker
    return splitScript(found ? found.text : paragraph).map((text) => ({ text, avatarId: owner }))
  })
}

/** Legendas das falas com áudio, no tempo de cada fala. */
export function captionsFromLines(lines: NarrationLine[]): VideoCaption[] {
  return lines.flatMap((line) => {
    if (!line.assetId || line.duration <= 0 || !line.text.trim()) return []
    const words = line.text.trim().split(/\s+/)
    const groups: string[] = []
    for (let i = 0; i < words.length; i += CAPTION_WORDS) groups.push(words.slice(i, i + CAPTION_WORDS).join(' '))
    const totalChars = groups.reduce((sum, group) => sum + group.length, 0)
    let cursor = line.start
    return groups.map((text) => {
      const start = cursor
      cursor += (line.duration * text.length) / totalChars
      return { id: uid(), text, start: Number(start.toFixed(2)), end: Number(cursor.toFixed(2)) }
    })
  })
}

/**
 * Painel "Falas": as falas do roteiro com a voz do avatar. Cada fala é gravada no microfone ou
 * gerada com a voz do avatar (ElevenLabs ou OpenRouter, como escolhido em Avatares) e entra na
 * faixa "Voz" da linha do tempo.
 */
export function NarrationPanel({
  contentId,
  narration,
  onChange,
  onPlayRange,
  onApplyCaptions,
  onClose
}: {
  contentId: string
  narration: Narration
  /** Recebe uma função: falas geradas em sequência não pisam umas nas outras. */
  onChange: (update: (current: Narration) => Narration) => void
  onPlayRange: (from: number, to: number) => void
  onApplyCaptions: (captions: VideoCaption[]) => void
  onClose: () => void
}) {
  const [avatars, setAvatars] = useState<Avatar[] | null>(null)
  const [providers, setProviders] = useState<SpeechProviderInfo[]>([])
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null)
  const [recordingId, setRecordingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    api.get<Avatar[]>('/api/avatars').then(setAvatars).catch((err) => setError(errorMessage(err)))
    api
      .get<SpeechProviderInfo[]>('/api/speech/providers')
      .then(setProviders)
      .catch(() => setProviders([]))
  }, [])

  const byId = (id: string | null) => avatars?.find((item) => item.id === id) ?? null
  const providerOf = (item: Avatar) => providers.find((entry) => entry.id === item.voice.provider) ?? null
  // Voz pronta do OpenRouter não precisa de gravações; clonar (nos dois serviços) precisa.
  const hasVoiceOf = (item: Avatar) =>
    (item.voice.provider === 'openrouter' && Boolean(item.voice.voice)) || item.voiceSamples.length > 0
  /** Por que não dá para gerar com a voz deste avatar (`null` quando dá). */
  const blockerFor = (item: Avatar | null) =>
    !item
      ? 'Escolha um avatar para gerar falas com a voz dele.'
      : !hasVoiceOf(item)
        ? `Grave a voz de ${item.name} em Avatares para gerar falas.`
        : !providerOf(item)?.available
          ? `Para gerar com a voz de ${item.name}, adicione a chave ${item.voice.provider === 'openrouter' ? 'do OpenRouter' : 'da ElevenLabs'} em Configurações.`
          : null

  const avatar = byId(narration.avatarId)
  const provider = avatar ? providerOf(avatar) : null
  const hasVoice = Boolean(avatar && hasVoiceOf(avatar))
  const cloneBlocker = blockerFor(avatar)
  const speakerAvatar = (line: NarrationLine) => byId(speakerOf(narration, line))
  const speakers = narrationSpeakers(narration).flatMap((id) => byId(id) ?? [])
  const manyAvatars = (avatars?.length ?? 0) > 1 && Boolean(avatar)

  const lines = narration.lines
  const pending = lines.filter((line) => line.text.trim() && ['empty', 'stale'].includes(statusOf(line)))
  // Só entram no "Gerar todas" as falas cujo avatar tem voz e chave.
  const ready = pending.filter((line) => blockerFor(speakerAvatar(line)) === null)
  const voiced = lines.filter((line) => line.assetId)
  const [dialogueOpen, setDialogueOpen] = useState(false)
  const [dialogue, setDialogue] = useState('')

  const mark = (id: string, on: boolean) =>
    setBusy((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const updateLine = (id: string, patch: Partial<NarrationLine>) =>
    onChange((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.id === id ? { ...line, ...patch } : line))
    }))

  /** Áudio novo: fala que não tinha áudio vai para depois da fala anterior com áudio. */
  const attachAudio = (id: string, result: SpeechResult, text: string, source: 'recorded' | 'cloned') =>
    onChange((current) => {
      const index = current.lines.findIndex((line) => line.id === id)
      const line = current.lines[index]
      if (!line) return current
      const previous = current.lines.slice(0, index).filter((item) => item.assetId && item.duration > 0)
      const after = previous.length > 0 ? Math.max(...previous.map(lineEnd)) + NARRATION_GAP_SECONDS : 0
      const start = line.assetId ? line.start : Number(after.toFixed(3))
      const next: NarrationLine = {
        ...line,
        assetId: result.assetId,
        duration: result.durationSeconds,
        spokenText: text,
        source,
        start
      }
      return { ...current, lines: current.lines.map((item) => (item.id === id ? next : item)) }
    })

  const generate = async (line: NarrationLine) => {
    const speaker = speakerAvatar(line)
    if (!speaker) return false
    const text = line.text.trim()
    if (!text) return false
    mark(line.id, true)
    setError(null)
    try {
      const result = await api.post<SpeechResult>(`/api/avatars/${speaker.id}/speak`, { text }, { timeoutMs: SPEAK_TIMEOUT_MS })
      attachAudio(line.id, result, text, 'cloned')
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      mark(line.id, false)
    }
  }

  const generateAll = async () => {
    const queue = [...ready]
    setBatch({ done: 0, total: queue.length })
    for (const [index, line] of queue.entries()) {
      if (!(await generate(line))) break
      setBatch({ done: index + 1, total: queue.length })
    }
    setBatch(null)
  }

  const saveRecording = async (line: NarrationLine, file: File) => {
    const data = new FormData()
    data.set('text', line.text)
    data.set('file', file)
    setError(null)
    try {
      const result = await api.upload<SpeechResult>('/api/speech/recordings', data, { timeoutMs: 120_000 })
      attachAudio(line.id, result, line.text.trim(), 'recorded')
      setRecordingId(null)
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    }
  }

  const addLine = (text = '') =>
    onChange((current) => ({
      ...current,
      lines: [...current.lines, { id: uid(), text, assetId: null, start: 0, duration: 0 }]
    }))

  /**
   * Falas novas a partir de parágrafos do roteiro, com o avatar de cada uma pelo nome ("Tonho: …").
   * Sem avatar principal, o primeiro que falar vira o principal.
   */
  const appendDialogue = (paragraphs: string[]) => {
    const parsed = dialogueLines(paragraphs, avatars ?? [])
    onChange((current) => {
      const main = current.avatarId ?? parsed.find((item) => item.avatarId)?.avatarId ?? null
      return {
        ...current,
        avatarId: main,
        lines: [
          ...current.lines,
          ...parsed.map(({ text, avatarId }) => ({
            id: uid(),
            text,
            assetId: null,
            start: 0,
            duration: 0,
            ...(avatarId && avatarId !== main ? { avatarId } : {})
          }))
        ]
      }
    })
    return parsed.length
  }

  /** Troca quem fala a fala; o principal não fica gravado na fala. */
  const setSpeaker = (line: NarrationLine, avatarId: string) =>
    onChange((current) => ({
      ...current,
      lines: current.lines.map((item) => {
        if (item.id !== line.id) return item
        if (avatarId !== current.avatarId) return { ...item, avatarId }
        const own = { ...item }
        delete own.avatarId
        return own
      })
    }))

  /** Exibição de um avatar: a do principal em `display`, a dos outros no `cast`. */
  const setDisplay = (avatarId: string, display: AvatarDisplay) =>
    onChange((current) =>
      avatarId === current.avatarId
        ? { ...current, display }
        : {
          ...current,
          cast: [...(current.cast ?? []).filter((entry) => entry.avatarId !== avatarId), { avatarId, display }]
        }
    )

  /** Falas das cenas do roteiro; sem cenas com fala, o texto da versão mais nova do roteiro. */
  const importScript = async () => {
    setImporting(true)
    setError(null)
    try {
      const scenes = await api.get<Scene[]>(`/api/contents/${contentId}/scenes`)
      let texts = scenes
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((scene) => scene.dialogue.trim())
        .filter(Boolean)
      if (texts.length === 0) {
        const scripts = await api.get<Script[]>(`/api/contents/${contentId}/scripts`)
        const latest = scripts.slice().sort((a, b) => b.version - a.version)[0]
        texts = latest ? [latest.hook, latest.body, latest.cta].join('\n').split(/\n+/) : []
      }
      if (appendDialogue(texts) === 0) {
        setError('O roteiro desta edição ainda não tem falas. Escreva as falas aqui ou no Roteiro.')
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setImporting(false)
    }
  }

  const avatarItems = [
    { value: '', label: 'Nenhum (só gravar)' },
    ...(avatars ?? []).map((item) => ({ value: item.id, label: item.name }))
  ]

  return (
    <section aria-label="Falas" className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <MicVocal className="size-4 text-primary" aria-hidden="true" />
            Falas
          </h2>
          <p className="text-sm text-muted-foreground">
            O texto do roteiro falado com a sua voz: grave cada fala ou gere com a voz do avatar.
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Fechar falas" onClick={onClose}>
          <X aria-hidden="true" />
        </Button>
      </div>

      <div className="space-y-1">
        <FieldLabel
          htmlFor="narration-avatar"
          hint="Fala de quem as falas sem outro avatar escolhido. Cada fala pode ter o seu (Quem fala)."
        >
          {manyAvatars ? 'Avatar principal' : 'Avatar'}
        </FieldLabel>
        <Select
          value={narration.avatarId ?? ''}
          onValueChange={(value) => onChange((current) => ({ ...current, avatarId: value ? String(value) : null }))}
          items={avatarItems}
        >
          <SelectTrigger id="narration-avatar" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {avatarItems.map((item) => (
              <SelectItem key={item.value || 'none'} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {avatars && avatars.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhum avatar ainda.{' '}
            <Link href="/avatares" className="font-medium text-primary underline-offset-4 hover:underline">
              Criar em Avatares
            </Link>
          </p>
        ) : cloneBlocker ? (
          <p className="text-xs text-muted-foreground">
            {cloneBlocker}{' '}
            {!provider?.available && hasVoice ? (
              <Link href="/configuracoes" className="font-medium text-primary underline-offset-4 hover:underline">
                Abrir Configurações
              </Link>
            ) : null}
            {' '}Gravar com o microfone funciona sem chave.
          </p>
        ) : avatar && avatar.voice.provider === 'elevenlabs' && !avatar.voiceClone?.upToDate ? (
          <p className="text-xs text-muted-foreground">
            A primeira fala clona a voz de {avatar.name} na ElevenLabs (leva um pouco mais).
          </p>
        ) : null}
      </div>

      {speakers.map((item) => (
        <AvatarDisplayFields
          key={item.id}
          avatarId={item.id}
          name={speakers.length > 1 ? item.name : null}
          hasMouths={REQUIRED_MOUTHS.every((shape) => item.mouths[shape])}
          display={displayFor(narration, item.id)}
          onChange={(display) => setDisplay(item.id, display)}
        />
      ))}

      {speakers.length > 1 ? (
        <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
          <input
            type="checkbox"
            checked={motionOn(narration)}
            onChange={(event) => onChange((current) => ({ ...current, motion: event.target.checked }))}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>
            <span className="block font-medium">Dinâmica entre os avatares</span>
            <span className="block text-xs text-muted-foreground">
              Quem fala fica na frente e maior, com um pulinho ao começar; quem ouve recua um pouco.
            </span>
          </span>
        </label>
      ) : null}

      {dialogueOpen ? (
        <div className="space-y-2 rounded-lg border p-3">
          <FieldLabel
            htmlFor="narration-dialogue"
            hint="Uma fala por linha, com o nome do avatar antes dos dois-pontos. Linha sem nome continua com quem falava."
          >
            Colar diálogo
          </FieldLabel>
          <Textarea
            id="narration-dialogue"
            rows={5}
            value={dialogue}
            placeholder={`${avatars?.[0]?.name ?? 'Tonho'}: Oi, tudo certo?\n${avatars?.[1]?.name ?? 'Miih'}: Tudo! E você?`}
            onChange={(event) => setDialogue(event.target.value)}
          />
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              disabled={!dialogue.trim()}
              onClick={() => {
                appendDialogue(dialogue.split(/\n+/))
                setDialogue('')
                setDialogueOpen(false)
              }}
            >
              <Plus aria-hidden="true" />
              Adicionar falas
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDialogueOpen(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {lines.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void importScript()} disabled={importing}>
            {importing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ListOrdered aria-hidden="true" />}
            Puxar falas do roteiro
          </Button>
          <Button size="sm" variant="outline" onClick={() => addLine()}>
            <Plus aria-hidden="true" />
            Fala em branco
          </Button>
          {!dialogueOpen ? (
            <Button size="sm" variant="outline" onClick={() => setDialogueOpen(true)}>
              <MessagesSquare aria-hidden="true" />
              Colar diálogo
            </Button>
          ) : null}
        </div>
      ) : (
        <ol className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
          {lines.map((line, index) => {
            const status = statusOf(line)
            const working = busy.has(line.id)
            const speaker = speakerAvatar(line)
            const lineBlocker = blockerFor(speaker)
            return (
              <li key={line.id} className="space-y-2 rounded-lg border p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Fala {index + 1}</span>
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', STATUS[status].tone)}>
                    {working ? 'Gerando…' : STATUS[status].label}
                    {line.assetId && !working ? ` · ${line.duration.toFixed(1).replace('.', ',')} s` : ''}
                  </span>
                </div>
                {manyAvatars ? (
                  <Select
                    value={speaker?.id ?? ''}
                    onValueChange={(value) => value && setSpeaker(line, String(value))}
                    items={(avatars ?? []).map((item) => ({ value: item.id, label: item.name }))}
                  >
                    <SelectTrigger aria-label={`Quem fala a fala ${index + 1}`} size="sm" className="w-full">
                      <SelectValue placeholder="Quem fala" />
                    </SelectTrigger>
                    <SelectContent>
                      {(avatars ?? []).map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                          {item.id === narration.avatarId ? ' (principal)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                <Textarea
                  aria-label={`Texto da fala ${index + 1}`}
                  rows={2}
                  value={line.text}
                  maxLength={2000}
                  onChange={(event) => updateLine(line.id, { text: event.target.value })}
                />
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant={status === 'empty' || status === 'stale' ? 'default' : 'outline'}
                    disabled={lineBlocker !== null || working || batch !== null || !line.text.trim()}
                    title={lineBlocker ?? `Gerar com a voz de ${speaker?.name ?? 'avatar'}`}
                    onClick={() => void generate(line)}
                  >
                    {working ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
                    {line.assetId ? 'Gerar de novo' : 'Gerar'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-pressed={recordingId === line.id}
                    disabled={working}
                    onClick={() => setRecordingId((current) => (current === line.id ? null : line.id))}
                  >
                    <Mic aria-hidden="true" />
                    Gravar
                  </Button>
                  {line.assetId ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onPlayRange(line.start, lineEnd(line))}
                      title={`Ouvir no vídeo (${line.start.toFixed(1).replace('.', ',')} s)`}
                    >
                      <Play aria-hidden="true" />
                      Ouvir
                    </Button>
                  ) : null}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="ml-auto"
                    aria-label={`Remover fala ${index + 1}`}
                    title="Remover fala"
                    disabled={working}
                    onClick={() =>
                      onChange((current) => ({ ...current, lines: current.lines.filter((item) => item.id !== line.id) }))
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                {recordingId === line.id ? (
                  <div className="rounded-md border bg-background p-2.5">
                    <VoiceRecorder
                      script={line.text}
                      saveLabel="Usar nesta fala"
                      minSeconds={1}
                      onSave={(file) => saveRecording(line, file)}
                    />
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}

      {lines.length > 0 ? (
        <div className="space-y-2 border-t pt-3">
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              disabled={ready.length === 0 || batch !== null || busy.size > 0}
              title={ready.length < pending.length ? 'Algumas falas são de um avatar sem voz ou sem chave e ficam de fora.' : undefined}
              onClick={() => void generateAll()}
            >
              {batch ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              {batch
                ? `Gerando ${batch.done + 1} de ${batch.total}…`
                : ready.length > 0
                  ? `Gerar ${plural(ready.length, 'fala', 'falas')}`
                  : pending.length > 0
                    ? 'Falas sem voz'
                    : 'Tudo gerado'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => addLine()}>
              <Plus aria-hidden="true" />
              Fala
            </Button>
            <Button size="sm" variant="outline" onClick={() => void importScript()} disabled={importing}>
              <ListOrdered aria-hidden="true" />
              Puxar do roteiro
            </Button>
            {!dialogueOpen ? (
              <Button size="sm" variant="outline" onClick={() => setDialogueOpen(true)}>
                <MessagesSquare aria-hidden="true" />
                Colar diálogo
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={voiced.length === 0}
              title="Coloca as falas uma depois da outra, a partir do começo do vídeo"
              onClick={() => onChange((current) => ({ ...current, lines: sequenceLines(current.lines) }))}
            >
              <ListOrdered aria-hidden="true" />
              Colocar em sequência
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={voiced.length === 0}
              title="Troca as legendas pelo texto das falas, no tempo de cada uma"
              onClick={() => onApplyCaptions(captionsFromLines(lines))}
            >
              <Captions aria-hidden="true" />
              Legendas das falas
            </Button>
          </div>
          <label className="flex items-center gap-3 text-sm">
            <span className="shrink-0 text-muted-foreground">Volume da voz</span>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={narration.volume}
              onChange={(event) => onChange((current) => ({ ...current, volume: Number(event.target.value) }))}
              className="flex-1 accent-primary"
            />
            <span className="w-11 text-right font-mono text-xs">{Math.round(narration.volume * 100)}%</span>
          </label>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  )
}

/** O avatar aparece falando no vídeo: liga/desliga, posição e tamanho (um bloco por avatar). */
function AvatarDisplayFields({
  avatarId,
  name,
  hasMouths,
  display,
  onChange
}: {
  avatarId: string
  /** Nome no título, quando há mais de um avatar falando. */
  name: string | null
  hasMouths: boolean
  display: AvatarDisplay
  onChange: (display: AvatarDisplay) => void
}) {
  const current = display
  const positionId = `avatar-position-${avatarId}`
  if (!hasMouths) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
        Para {name ?? 'o avatar'} aparecer falando no vídeo, crie as bocas em{' '}
        <Link href="/avatares" className="font-medium text-primary underline-offset-4 hover:underline">
          Avatares
        </Link>
        .
      </p>
    )
  }
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={current.show}
          onChange={(event) => onChange({ ...current, show: event.target.checked })}
          className="size-4 accent-primary"
        />
        {name ? `Mostrar ${name} falando no vídeo` : 'Mostrar o avatar falando no vídeo'}
      </label>
      {current.show ? (
        <div className="space-y-3">
          <div className="space-y-1">
            <FieldLabel htmlFor={positionId}>Posição</FieldLabel>
            <Select
              value={current.position}
              onValueChange={(value) => onChange({ ...current, position: value as AvatarPosition })}
              items={POSITION_ITEMS}
            >
              <SelectTrigger id={positionId} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {POSITION_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="space-y-1 text-sm">
            <span className="block font-medium">Tamanho</span>
            <span className="flex items-center gap-2">
              <input
                type="range"
                min={0.15}
                max={0.9}
                step={0.05}
                value={current.size}
                onChange={(event) => onChange({ ...current, size: Number(event.target.value) })}
                className="flex-1 accent-primary"
              />
              <span className="w-11 text-right font-mono text-xs">{Math.round(current.size * 100)}%</span>
            </span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(current.mirror)}
              onChange={(event) => onChange({ ...current, mirror: event.target.checked })}
              className="size-4 accent-primary"
            />
            Espelhar (olhar para o outro lado)
          </label>
        </div>
      ) : null}
    </div>
  )
}
