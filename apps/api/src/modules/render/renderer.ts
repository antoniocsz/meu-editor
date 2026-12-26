import fs from 'node:fs'
import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import ffprobeStatic from 'ffprobe-static'
import {
  avatarBox,
  avatarMotionExpr,
  avatarMotionFilters,
  blinkTimeline,
  captionBottom,
  mouthAsset,
  mouthTimeline,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_OVERLAY_ANIMATION,
  OVERLAY_LAYOUT,
  motionOn,
  overlayMotionExpr,
  speakerOf,
  talkSpans,
  visibleCast,
  withBlinks,
  type RenderFormat,
  type AvatarPosition,
  type RenderJob,
  type TalkSpan,
  type VideoProject
} from '@saas/contracts'
import type { Db } from '../../storage'
import { assetFilePath, dataRoot } from '../../storage'
import { getAsset, getAssetFile } from '../assets/repository'
import { getVideoProject, validateVideoProject } from '../video/repository'
import { getAvatar } from '../avatars/repository'
import { createLipSync } from '../lipsync/routes'
import { updateRenderJob } from './repository'
import { buildCaptionsAss, CAPTION_LAYOUT } from './captions-ass'

export const FORMATS: Record<RenderFormat, [number, number]> = {
  '9:16': [1080, 1920],
  '16:9': [1920, 1080],
  '1:1': [1080, 1080]
}

const now = () => new Date().toISOString()

function escapeFilterPath(value: string) {
  return value.replace(/\\/g, '/').replace(/:/g, '\\:')
}

function fontOption() {
  const windowsFont = 'C:/Windows/Fonts/arialbd.ttf'
  if (process.platform === 'win32' && fs.existsSync(windowsFont)) {
    return `fontfile=${escapeFilterPath(windowsFont)}`
  }
  return "font='Sans'"
}

/**
 * Fonte das legendas ASS. No Windows, copia só a Arial Bold para uma pasta do job: apontar o
 * libass para C:/Windows/Fonts inteiro faz o fontconfig varrer centenas de fontes a cada render.
 */
function assFont(exportDir: string, jobId: string): { font: string; fontsDir: string | null } {
  const windowsFont = 'C:/Windows/Fonts/arialbd.ttf'
  if (process.platform === 'win32' && fs.existsSync(windowsFont)) {
    const fontsDir = `cap-${jobId}-fonts`
    fs.mkdirSync(path.join(exportDir, fontsDir), { recursive: true })
    fs.copyFileSync(windowsFont, path.join(exportDir, fontsDir, 'arialbd.ttf'))
    return { font: 'Arial', fontsDir }
  }
  return { font: 'Sans', fontsDir: null }
}

/** Avatar falando por cima do vídeo: sequência de imagens das bocas (input concat) e a caixa. */
export interface AvatarOverlay {
  inputIndex: number
  x: number
  y: number
  width: number
  height: number
  position?: AvatarPosition
  mirror?: boolean
  /** Com a dinâmica entre avatares: os trechos em que este fala (foco, pulo, balanço). */
  spans?: TalkSpan[] | null
}

/** Corrente de filtros de um avatar: imagem, espelho, cor e tamanho conforme o foco. */
function avatarChain(avatar: AvatarOverlay, index: number): string[] {
  const head = `[${avatar.inputIndex}:v]fps=30,format=rgba,scale=${avatar.width}:${avatar.height},setsar=1${avatar.mirror ? ',hflip' : ''}`
  if (!avatar.spans) return [`${head}[avt${index}]`]
  const motion = avatarMotionFilters(avatarMotionExpr(avatar.spans))
  const size = (side: number) => `trunc(${side}*${motion.scale}/2)*2`
  return [
    // Quem ouve fica mais escuro e menos saturado (o eq trabalha em YUV com alfa).
    `${head},format=yuva444p,eq=brightness='${motion.brightness}':saturation='${motion.saturation}':eval=frame,` +
      `format=rgba,scale=w='${size(avatar.width)}':h='${size(avatar.height)}':eval=frame,split[avt${index}][avf${index}]`
  ]
}

/** Posição do avatar: centrado na caixa, apoiado na base dela e subindo com o pulo e o balanço. */
function avatarPlacement(avatar: AvatarOverlay): string {
  if (!avatar.spans) return `${avatar.x}:${avatar.y}`
  const motion = avatarMotionFilters(avatarMotionExpr(avatar.spans))
  return `x='${avatar.x}+(${avatar.width}-overlay_w)/2':y='${avatar.y}+${avatar.height}-overlay_h-${avatar.height}*${motion.lift}'`
}

export interface FilterPlan {
  filter: string
  /** true quando existe pelo menos uma fonte de áudio para mapear. */
  hasAudio: boolean
  /** Índice do input da faixa externa (depois dos clipes), quando houver. */
  externalAudioIndex: number | null
  /** Rótulo do áudio final no filtro (`[aout]`, ou `[avoice]` com falas). */
  audioLabel: string
  /** Áudios das falas, na ordem dos inputs que vêm depois da trilha. */
  narrationAssetIds: string[]
}

/** Falas com áudio que entram no render. */
export function voicedLines(project: VideoProject) {
  return (project.narration?.lines ?? []).filter((line) => line.assetId && line.duration > 0)
}

export function buildFilter(
  project: VideoProject,
  width: number,
  height: number,
  exportDir: string,
  jobId: string,
  clipHasAudio: boolean[] = [],
  avatars: AvatarOverlay[] = []
): FilterPlan {
  const parts: string[] = []
  const labels: string[] = []

  project.clips.forEach((clip, index) => {
    if (clip.trimEnd <= clip.trimStart) {
      throw new Error(`clipe ${clip.name} com trim inválido`)
    }
    labels.push(`[v${index}]`)
    parts.push(
      `[${index}:v]trim=start=${clip.trimStart}:end=${clip.trimEnd},setpts=PTS-STARTPTS,` +
        'fps=30,settb=AVTB,format=yuv420p,' +
        `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1[v${index}]`
    )

    if (clipHasAudio[index]) {
      const volume = Math.max(0, Math.min(2, clip.volume ?? 1))
      parts.push(
        `[${index}:a]atrim=start=${clip.trimStart}:end=${clip.trimEnd},asetpts=PTS-STARTPTS,` +
          `volume=${volume},aresample=48000,` +
          `aformat=sample_fmts=fltp:channel_layouts=stereo[a${index}]`
      )
    }
  })

  if (labels.length > 1) {
    parts.push(`${labels.join('')}concat=n=${labels.length}:v=1:a=0[base]`)
  } else {
    parts.push('[v0]null[base]')
  }

  // Os avatares entram antes de legendas e destaques: o texto fica por cima deles.
  let canvas = '[base]'
  avatars.forEach((avatar, index) => {
    parts.push(
      ...avatarChain(avatar, index),
      // Com a dinâmica, esta cópia some enquanto a da frente (abaixo) aparece: borda sem dobrar.
      `${canvas}[avt${index}]overlay=${avatarPlacement(avatar)}:eof_action=pass:format=auto` +
        `${avatar.spans ? `:enable='lte(${avatarMotionExpr(avatar.spans).focus},0.5)'` : ''}[withavatar${index}]`
    )
    canvas = `[withavatar${index}]`
  })
  // Quem fala passa para a frente: uma segunda cópia por cima, ligada enquanto o foco é dele.
  avatars.forEach((avatar, index) => {
    if (!avatar.spans) return
    const focus = avatarMotionExpr(avatar.spans).focus
    parts.push(
      `${canvas}[avf${index}]overlay=${avatarPlacement(avatar)}:eof_action=pass:format=auto:enable='gt(${focus},0.5)'[front${index}]`
    )
    canvas = `[front${index}]`
  })
  // Com avatar embaixo, a legenda sobe para não cobrir o rosto.
  const placed = avatars.flatMap((avatar) => (avatar.position ? [{ position: avatar.position, box: avatar }] : []))

  const draw: string[] = []
  const font = fontOption()

  const captionStyle = project.captionStyle ?? DEFAULT_CAPTION_STYLE
  if (captionStyle.preset !== 'box' && project.captions.length > 0) {
    // Destaque palavra a palavra: o libass desenha, com um evento por palavra.
    const { font: assFontName, fontsDir } = assFont(exportDir, jobId)
    const file = `cap-${jobId}-captions.ass`
    fs.writeFileSync(
      path.join(exportDir, file),
      buildCaptionsAss(project.captions, captionStyle, {
        width,
        height,
        font: assFontName,
        bottom: captionBottom(height, placed, Math.round(height * CAPTION_LAYOUT.bottomMargin))
      }),
      'utf8'
    )
    draw.push(`subtitles=filename=${file}${fontsDir ? `:fontsdir=${fontsDir}` : ''}`)
  }

  const boxCaptions = captionStyle.preset === 'box' ? project.captions : []
  const boxBottom = captionBottom(height, placed, 80)
  boxCaptions.forEach((caption, index) => {
    const file = `cap-${jobId}-${index}.txt`
    fs.writeFileSync(path.join(exportDir, file), caption.text, 'utf8')
    draw.push(
      `drawtext=textfile=${file}:${font}:fontsize=48:fontcolor=white:expansion=none:` +
        `box=1:boxcolor=black@0.5:boxborderw=12:x=(w-text_w)/2:y=h-th-${boxBottom}:` +
        `enable='between(t,${caption.start},${caption.end})'`
    )
  })

  // Destaques: tamanho e margens proporcionais ao quadro (os mesmos do player) e, se animados,
  // opacidade, posição e tamanho calculados quadro a quadro pelas curvas de `overlay-motion`.
  const overlaySize = Math.round(Math.min(width, height) * OVERLAY_LAYOUT.fontSize)
  const overlayMargin = Math.round(height * OVERLAY_LAYOUT.edgeMargin)
  const overlayPad = Math.round(overlaySize * OVERLAY_LAYOUT.boxPadding)
  project.overlays.forEach((overlay, index) => {
    const file = `ov-${jobId}-${index}.txt`
    fs.writeFileSync(path.join(exportDir, file), overlay.text, 'utf8')
    const motion = overlayMotionExpr(overlay.animation ?? DEFAULT_OVERLAY_ANIMATION, overlay.start, overlay.end)
    const baseY =
      overlay.position === 'top'
        ? String(overlayMargin)
        : overlay.position === 'center'
          ? '(h-th)/2'
          : `h-th-${overlayMargin}`
    const y = motion.offsetY === '0' ? baseY : `${baseY}+h*${motion.offsetY}`
    const size = motion.scale === '1' ? String(overlaySize) : `'${overlaySize}*${motion.scale}'`
    const alpha = motion.alpha === '1' ? '' : `alpha='${motion.alpha}':`
    draw.push(
      `drawtext=textfile=${file}:${font}:fontsize=${size}:fontcolor=white:expansion=none:` +
        `box=1:boxcolor=black@0.35:boxborderw=${overlayPad}:x=(w-text_w)/2:y='${y}':${alpha}` +
        `enable='between(t,${overlay.start},${overlay.end})'`
    )
  })

  if (draw.length > 0) {
    parts.push(`${canvas}${draw.join(',')}[vout]`)
  } else {
    parts.push(`${canvas}null[vout]`)
  }

  const clipAudio = project.clips.flatMap((_, index) =>
    clipHasAudio[index] ? [`[a${index}]`] : []
  )
  let audioOut: string | null = null

  if (clipAudio.length > 1) {
    parts.push(`${clipAudio.join('')}concat=n=${clipAudio.length}:v=0:a=1[aclip]`)
    audioOut = '[aclip]'
  } else if (clipAudio.length === 1) {
    parts.push(`${clipAudio[0]}anull[aclip]`)
    audioOut = '[aclip]'
  }

  const externalAudioIndex = project.audioAssetId ? project.clips.length : null
  if (externalAudioIndex !== null) {
    const volume = Math.max(0, Math.min(2, project.audioVolume ?? 1))
    parts.push(
      `[${externalAudioIndex}:a]volume=${volume},aresample=48000,` +
        'aformat=sample_fmts=fltp:channel_layouts=stereo[aext]'
    )
    if (audioOut) {
      parts.push(`${audioOut}[aext]amix=inputs=2:duration=longest:normalize=0[aout]`)
    } else {
      parts.push('[aext]anull[aout]')
    }
    audioOut = '[aout]'
  } else if (audioOut !== null) {
    parts.push(`${audioOut}anull[aout]`)
    audioOut = '[aout]'
  }

  // Falas: cada áudio entra no seu tempo (adelay) e soma com o resto. O áudio final é completado
  // com silêncio e cortado na duração exata do vídeo: `apad` sem fim + `-shortest` falha no
  // FFmpeg 6.1 ("No space left on device").
  const voiced = voicedLines(project)
  let audioLabel = '[aout]'
  if (voiced.length > 0) {
    const first = project.clips.length + (externalAudioIndex !== null ? 1 : 0)
    const volume = Math.max(0, Math.min(2, project.narration?.volume ?? 1))
    const total = Number(
      project.clips.reduce((sum, clip) => sum + Math.max(0, clip.trimEnd - clip.trimStart), 0).toFixed(3)
    )
    const fit = `apad=whole_dur=${total},atrim=0:${total}`
    voiced.forEach((line, k) => {
      const delay = Math.round(line.start * 1000)
      parts.push(
        `[${first + k}:a]atrim=0:${line.duration},asetpts=PTS-STARTPTS,volume=${volume},aresample=48000,` +
          `aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${delay}|${delay}[n${k}]`
      )
    })
    const labels = voiced.map((_, k) => `[n${k}]`)
    if (labels.length > 1) {
      parts.push(`${labels.join('')}amix=inputs=${labels.length}:duration=longest:normalize=0[narr]`)
    } else {
      parts.push(`${labels[0]}anull[narr]`)
    }
    if (audioOut) {
      parts.push(`${audioOut}[narr]amix=inputs=2:duration=longest:normalize=0,${fit}[avoice]`)
    } else {
      parts.push(`[narr]${fit}[avoice]`)
    }
    audioOut = '[avoice]'
    audioLabel = '[avoice]'
  }

  return {
    filter: parts.join(';'),
    hasAudio: audioOut !== null,
    externalAudioIndex,
    audioLabel,
    narrationAssetIds: voiced.map((line) => line.assetId as string)
  }
}

/** Caminho para o `ffconcat`: entre aspas simples, com a aspa escapada. */
const concatPath = (file: string) => `'${file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`

/**
 * Prepara os avatares falando: para cada um do elenco visível, as bocas das falas dele (Rhubarb ou
 * volume), a linha do tempo da boca no vídeo inteiro (repouso enquanto os outros falam) e a lista
 * `ffconcat` de imagens. Fica de fora o avatar desligado, apagado ou sem as bocas.
 */
export async function planAvatars(
  db: Db,
  project: VideoProject,
  frame: { width: number; height: number },
  exportDir: string,
  jobId: string,
  firstInputIndex: number,
  mouthCues: ReturnType<typeof createLipSync> = createLipSync(db)
): Promise<Array<{ overlay: AvatarOverlay; listFile: string }>> {
  const narration = project.narration
  if (!narration) return []
  const out: Array<{ overlay: AvatarOverlay; listFile: string }> = []
  for (const member of visibleCast(narration)) {
    const planned = await planAvatar(db, project, member, frame, exportDir, jobId, firstInputIndex + out.length, mouthCues)
    if (planned) out.push(planned)
  }
  return out
}

async function planAvatar(
  db: Db,
  project: VideoProject,
  member: ReturnType<typeof visibleCast>[number],
  frame: { width: number; height: number },
  exportDir: string,
  jobId: string,
  inputIndex: number,
  mouthCues: ReturnType<typeof createLipSync>
): Promise<{ overlay: AvatarOverlay; listFile: string } | null> {
  const narration = project.narration!
  let mouths
  let blinkAsset: string | null
  try {
    const avatar = getAvatar(db, member.avatarId)
    mouths = avatar.mouths
    blinkAsset = avatar.blinkAssetId
  } catch {
    return null
  }
  const rest = mouthAsset(mouths, 'X')
  if (!rest) return null

  const total = project.clips.reduce((sum, clip) => sum + Math.max(0, clip.trimEnd - clip.trimStart), 0)
  const own = voicedLines(project).filter((line) => speakerOf(narration, line) === member.avatarId)
  const lines = await Promise.all(
    own.map(async (line) => {
      const cues = await mouthCues(line.assetId as string)
        .then((result) => result.cues)
        .catch(() => [])
      return { start: line.start, duration: line.duration, cues }
    })
  )
  const mouthCuesAll = mouthTimeline(lines, total)
  // Com a imagem de olhos fechados, o avatar pisca de tempos em tempos.
  const timeline = blinkAsset
    ? withBlinks(mouthCuesAll, blinkTimeline(mouthCuesAll, total, member.phase))
    : mouthCuesAll
  const restAsset = getAsset(db, rest)
  const overlay = {
    inputIndex,
    ...avatarBox(member.display, frame, { width: restAsset.width ?? 512, height: restAsset.height ?? 512 }),
    position: member.display.position,
    mirror: Boolean(member.display.mirror),
    spans: motionOn(narration) ? talkSpans(own) : null
  }

  const entries: string[] = ['ffconcat version 1.0']
  let last = rest
  for (const cue of timeline) {
    last = (cue.shape === 'blink' ? blinkAsset : mouthAsset(mouths, cue.shape)) ?? rest
    entries.push(`file ${concatPath(assetFilePath(getAssetFile(db, last)))}`, `duration ${(cue.end - cue.start).toFixed(3)}`)
  }
  // O último arquivo se repete sem duração: sem isso o concat ignora a duração do anterior.
  entries.push(`file ${concatPath(assetFilePath(getAssetFile(db, last)))}`)
  const listFile = `cap-${jobId}-mouths-${inputIndex}.txt`
  fs.writeFileSync(path.join(exportDir, listFile), `${entries.join('\n')}\n`, 'utf8')
  return { overlay, listFile }
}

export async function probeHasAudio(file: string): Promise<boolean> {
  const ffprobe = ffprobeStatic?.path
  if (!ffprobe) return false
  return new Promise((resolve) => {
    const child = spawn(
      ffprobe,
      ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'json', file],
      { shell: false, stdio: ['ignore', 'pipe', 'ignore'] }
    )
    let output = ''
    child.stdout?.on('data', (chunk) => {
      output = `${output}${chunk}`
    })
    child.on('error', () => resolve(false))
    child.on('close', () => {
      try {
        const parsed = JSON.parse(output) as { streams?: unknown[] }
        resolve((parsed.streams?.length ?? 0) > 0)
      } catch {
        resolve(false)
      }
    })
  })
}

export function exportDirFor(contentId: string) {
  return path.join(dataRoot(), 'exports', contentId)
}

/** Créditos (autoria e licença) dos arquivos de terceiros usados no vídeo, sem repetir. */
/** Imagens dos avatares que aparecem no vídeo (bocas), para o crédito do estilo. */
function avatarAssetIds(db: Db, project: VideoProject): string[] {
  if (!project.narration) return []
  return visibleCast(project.narration).flatMap((member) => {
    try {
      const avatar = getAvatar(db, member.avatarId)
      return [...Object.values(avatar.mouths), ...(avatar.blinkAssetId ? [avatar.blinkAssetId] : [])]
    } catch {
      return []
    }
  })
}

export function projectCredits(db: Db, project: VideoProject) {
  const ids = [
    ...new Set([...project.clips.map((clip) => clip.assetId), project.audioAssetId ?? '', ...avatarAssetIds(db, project)])
  ].filter(Boolean)
  const seen = new Set<string>()
  return ids.flatMap((id) => {
    try {
      const credit = getAsset(db, id).credit
      // As 9 bocas do mesmo estilo têm o mesmo crédito: entra uma vez.
      if (!credit || seen.has(credit.attribution)) return []
      seen.add(credit.attribution)
      return [credit]
    } catch {
      return []
    }
  })
}

export function exportPackage(db: Db, contentId: string, format: RenderFormat, project: VideoProject) {
  return {
    contentId,
    format,
    generatedAt: now(),
    clips: project.clips,
    captions: project.captions,
    overlays: project.overlays,
    audioAssetId: project.audioAssetId,
    narration: project.narration,
    credits: projectCredits(db, project),
    platforms: ['tiktok', 'reels', 'shorts', 'youtube', 'instagram']
  }
}

export interface RenderOptions {
  signal?: AbortSignal
  timeoutMs?: number
}

function safeUpdate(db: Db, id: string, patch: Parameters<typeof updateRenderJob>[2]) {
  try {
    updateRenderJob(db, id, patch)
  } catch {
    // O banco pode ter fechado durante o shutdown; não derruba o processo.
  }
}

function killProcessTree(child: ChildProcess) {
  if (!child.pid) return
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { shell: false, stdio: 'ignore' })
    return
  }
  child.kill('SIGKILL')
}

export function removeTemporaryFiles(exportDir: string, jobId: string): number {
  if (!fs.existsSync(exportDir)) return 0
  let removed = 0
  for (const file of fs.readdirSync(exportDir)) {
    if (file.startsWith(`cap-${jobId}-`) || file.startsWith(`ov-${jobId}-`)) {
      fs.rmSync(path.join(exportDir, file), { recursive: true, force: true })
      removed++
    }
  }
  return removed
}

/** Remove exports de conteúdos que não existem mais (cascade do banco não toca no disco). */
export function cleanupOrphanExports(db: Db): number {
  const root = path.join(dataRoot(), 'exports')
  if (!fs.existsSync(root)) return 0
  let removed = 0
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const content = db.prepare('SELECT 1 AS ok FROM contents WHERE id = ?').get(entry.name)
    if (!content) {
      fs.rmSync(path.join(root, entry.name), { recursive: true, force: true })
      removed++
    }
  }
  return removed
}

export async function executeRender(
  db: Db,
  job: RenderJob,
  options: RenderOptions = {}
): Promise<void> {
  const exportDir = exportDirFor(job.contentId)
  try {
    await runRender(db, job, options, exportDir)
  } finally {
    removeTemporaryFiles(exportDir, job.id)
  }
}

async function runRender(
  db: Db,
  job: RenderJob,
  options: RenderOptions,
  exportDir: string
): Promise<void> {
  const project = getVideoProject(db, job.contentId)
  if (project.clips.length === 0) {
    safeUpdate(db, job.id, { status: 'error', error: 'timeline sem clipes' })
    return
  }
  const issues = validateVideoProject(db, project)
  if (issues.length > 0) {
    safeUpdate(db, job.id, { status: 'error', error: issues.map((issue) => issue.message).join('; ') })
    return
  }

  const [width, height] = FORMATS[job.format]!
  fs.mkdirSync(exportDir, { recursive: true })
  const outputFile = `${job.id}.mp4`
  const outputPath = path.join(exportDir, outputFile)

  if (process.env.RENDER_MODE === 'mock') {
    if (options.signal?.aborted) {
      safeUpdate(db, job.id, { status: 'error', error: 'render interrompido' })
      return
    }
    fs.writeFileSync(outputPath, 'mock-video')
    fs.writeFileSync(
      path.join(exportDir, `${job.id}.json`),
      JSON.stringify(exportPackage(db, job.contentId, job.format, project), null, 2)
    )
    safeUpdate(db, job.id, { status: 'done', outputPath })
    return
  }

  safeUpdate(db, job.id, { status: 'running' })

  try {
    const clipPaths = project.clips.map((clip) => assetFilePath(getAssetFile(db, clip.assetId)))
    const audioPath = project.audioAssetId
      ? assetFilePath(getAssetFile(db, project.audioAssetId))
      : null
    const clipHasAudio = await Promise.all(clipPaths.map((file) => probeHasAudio(file)))
    const avatarIndex = project.clips.length + (audioPath ? 1 : 0) + voicedLines(project).length
    const avatars = await planAvatars(db, project, { width, height }, exportDir, job.id, avatarIndex)
    const plan = buildFilter(
      project,
      width,
      height,
      exportDir,
      job.id,
      clipHasAudio,
      avatars.map((avatar) => avatar.overlay)
    )

    const args = ['-y']
    for (const clip of clipPaths) args.push('-i', clip)
    if (audioPath) args.push('-i', audioPath)
    for (const id of plan.narrationAssetIds) args.push('-i', assetFilePath(getAssetFile(db, id)))
    for (const avatar of avatars) args.push('-f', 'concat', '-safe', '0', '-i', avatar.listFile)
    // O filtro vai num arquivo: com vários avatares e legendas ele passa do limite da linha de
    // comando do Windows (32 mil caracteres).
    const filterFile = `cap-${job.id}-filter.txt`
    fs.writeFileSync(path.join(exportDir, filterFile), plan.filter, 'utf8')
    args.push('-filter_complex_script', filterFile, '-map', '[vout]')
    if (plan.hasAudio) {
      args.push('-map', plan.audioLabel)
      if (audioPath) args.push('-shortest')
    } else {
      args.push('-an')
    }
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outputFile
    )

    fs.writeFileSync(
      path.join(exportDir, `${job.id}.json`),
      JSON.stringify(exportPackage(db, job.contentId, job.format, project), null, 2)
    )

    if (!ffmpegPath) throw new Error('ffmpeg-static não disponível')
    const child = spawn(ffmpegPath, args, { cwd: exportDir, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr?.on('data', (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-2000)
    })

    await new Promise<void>((resolve) => {
      let settled = false
      let timer: NodeJS.Timeout | null = null

      const finish = (patch: Parameters<typeof updateRenderJob>[2]) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        options.signal?.removeEventListener('abort', onAbort)
        safeUpdate(db, job.id, patch)
        resolve()
      }

      const onAbort = () => {
        killProcessTree(child)
        finish({ status: 'error', error: 'render interrompido' })
      }

      if (options.signal?.aborted) {
        onAbort()
        return
      }
      options.signal?.addEventListener('abort', onAbort, { once: true })

      if (options.timeoutMs && options.timeoutMs > 0) {
        timer = setTimeout(() => {
          killProcessTree(child)
          finish({
            status: 'error',
            error: `render excedeu o tempo limite de ${Math.round(options.timeoutMs! / 1000)}s`
          })
        }, options.timeoutMs)
      }

      child.on('error', (err) => finish({ status: 'error', error: err.message }))
      child.on('close', (code) => {
        if (code === 0) finish({ status: 'done', outputPath, error: null })
        else finish({ status: 'error', error: stderr || `ffmpeg saiu com ${code}` })
      })
    })
  } catch (err) {
    safeUpdate(db, job.id, {
      status: 'error',
      error: err instanceof Error ? err.message : String(err)
    })
  }
}
