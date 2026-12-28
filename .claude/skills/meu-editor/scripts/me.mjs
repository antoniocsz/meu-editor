#!/usr/bin/env node
// Ajudante para falar com o Meu Editor instalado (app desktop) pela API local.
//
//   node me.mjs porta                         → endereço da API do app aberto
//   node me.mjs get <caminho>                 → GET e imprime o JSON (ex.: api/avatars)
//   node me.mjs send <MÉTODO> <caminho> <json|@arquivo.json>
//   node me.mjs upload <arquivo> [nome]        → POST api/assets; imprime o asset
//   node me.mjs legendas <contentId>           → troca as legendas pelo texto das falas (7 palavras)
//   node me.mjs render <contentId> [saida.mp4] [9:16|16:9|1:1] → renderiza, espera e copia o MP4
//
// O endereço vem de ME_API (ex.: http://127.0.0.1:53446/) ou é descoberto sozinho.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

async function findApi() {
  if (process.env.ME_API) return process.env.ME_API.replace(/\/?$/, '/')
  // O app escolhe uma porta livre a cada abertura: procura as portas abertas pelos processos dele.
  const ps =
    "$ids = (Get-Process | Where-Object { $_.ProcessName -like 'Meu Editor*' }).Id; " +
    'Get-NetTCPConnection -State Listen | Where-Object { $ids -contains $_.OwningProcess } | ' +
    'ForEach-Object { $_.LocalPort }'
  let ports = []
  try {
    ports = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8' })
      .split(/\s+/)
      .filter(Boolean)
  } catch {}
  for (const port of ports) {
    const base = `http://127.0.0.1:${port}/`
    try {
      const r = await fetch(base + 'api/contents', { signal: AbortSignal.timeout(3000) })
      if (r.ok) return base
    } catch {}
  }
  throw new Error('Meu Editor não está aberto (nenhuma porta respondeu). Abra o app e tente de novo.')
}

async function call(api, method, url, body) {
  const r = await fetch(api + url.replace(/^\//, ''), {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const text = await r.text()
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}

const MIME = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' }

async function upload(api, file, name = path.basename(file)) {
  const form = new FormData()
  form.append('file', new Blob([fs.readFileSync(file)], { type: MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' }), name)
  const r = await fetch(api + 'api/assets', { method: 'POST', body: form })
  const text = await r.text()
  if (!r.ok) throw new Error(`upload → ${r.status} ${text}`)
  return JSON.parse(text)
}

/** As mesmas legendas do botão "Legendas das falas": grupos de 7 palavras, tempo pelo tamanho. */
function captionsFromLines(lines) {
  return lines.flatMap((line) => {
    if (!line.assetId || !(line.duration > 0) || !line.text.trim()) return []
    const words = line.text.trim().split(/\s+/)
    const groups = []
    for (let i = 0; i < words.length; i += 7) groups.push(words.slice(i, i + 7).join(' '))
    const total = groups.reduce((sum, group) => sum + group.length, 0)
    let cursor = line.start
    return groups.map((text, k) => {
      const start = cursor
      cursor += (line.duration * text.length) / total
      return { id: `cap-${line.id}-${k}`, text, start: +start.toFixed(2), end: +cursor.toFixed(2) }
    })
  })
}

/** Corpo do PUT a partir do projeto lido (o GET traz campos que o PUT não aceita). */
function putBody(project) {
  const { contentId, updatedAt, ...rest } = project
  return rest
}

const [cmd, ...args] = process.argv.slice(2)
if (!['porta', 'get', 'send', 'upload', 'legendas', 'render'].includes(cmd)) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 11).join('\n'))
  process.exit(cmd ? 1 : 0)
}
const api = await findApi()
const print = (value) => console.log(JSON.stringify(value, null, 2))

if (cmd === 'porta') console.log(api)
else if (cmd === 'get') print(await call(api, 'GET', args[0]))
else if (cmd === 'send') {
  const raw = args[2]?.startsWith('@') ? fs.readFileSync(args[2].slice(1), 'utf8') : args[2]
  print(await call(api, args[0].toUpperCase(), args[1], raw === undefined ? undefined : JSON.parse(raw)))
} else if (cmd === 'upload') print(await upload(api, args[0], args[1]))
else if (cmd === 'legendas') {
  const project = await call(api, 'GET', `api/contents/${args[0]}/video`)
  const captions = captionsFromLines(project.narration.lines)
  await call(api, 'PUT', `api/contents/${args[0]}/video`, { ...putBody(project), captions })
  console.log(`${captions.length} legendas a partir de ${project.narration.lines.length} falas`)
} else if (cmd === 'render') {
  const [contentId, out, format = '9:16'] = args
  const job = await call(api, 'POST', `api/contents/${contentId}/render`, { format })
  let state = job
  while (!['done', 'error', 'failed'].includes(state.status)) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    state = await call(api, 'GET', `api/render-jobs/${job.id}`)
  }
  if (state.status !== 'done') throw new Error(`render falhou: ${state.error ?? state.status}`)
  if (out) fs.copyFileSync(state.outputPath, out)
  console.log(out ? `pronto: ${out}` : `pronto: ${state.outputPath}`)
}
