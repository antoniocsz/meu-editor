// Renderiza uma página animada (window.render(frame), window.TOTAL) quadro a quadro pelo Chrome
// sem janela (protocolo de depuração) e passa os quadros ao ffmpeg, a 30 fps.
//   node render-pagina.mjs pagina.html saida.mp4          → MP4 completo
//   node render-pagina.mjs pagina.html --png 90,300,600   → PNGs de conferência (q0090.png…)
// Chrome: CHROME ou o caminho padrão. ffmpeg: FFMPEG, o que vem com o Meu Editor instalado ou o do PATH.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const [html, out, list] = process.argv.slice(2)
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const bundled = path.join(process.env.LOCALAPPDATA ?? '', 'Programs/Meu Editor/resources/api/node_modules/ffmpeg-static/ffmpeg.exe')
const FF = process.env.FFMPEG ?? (fs.existsSync(bundled) ? bundled : 'ffmpeg')
const port = 9400
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'render-pagina-'))
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--hide-scrollbars', '--window-size=1080,1920', 'about:blank'], { stdio: 'ignore' })

let target
for (let i = 0; i < 50 && !target; i++) {
  await new Promise((r) => setTimeout(r, 300))
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page') } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let seq = 0
const waiting = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id) }
})
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq
  waiting.set(id, (m) => (m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result)))
  ws.send(JSON.stringify({ id, method, params }))
})
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value

await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false })
await send('Page.enable')
await send('Page.navigate', { url: 'file:///' + path.resolve(html).replace(/\\/g, '/') })
for (let i = 0; i < 100; i++) {
  await new Promise((r) => setTimeout(r, 200))
  if (await evaluate('document.readyState === "complete" && typeof window.render === "function"')) break
}
await evaluate('document.fonts.ready.then(() => document.fonts.check("60px \'Archivo Black\'"))').then((ok) =>
  console.log('fonte Archivo Black', ok ? 'carregada' : 'NÃO carregada'))
const shot = async (frame, format = 'jpeg') => {
  await evaluate(`render(${frame})`)
  const r = await send('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality: 92 } : {}) })
  return Buffer.from(r.data, 'base64')
}

if (out === '--png') {
  for (const f of list.split(',').map(Number)) fs.writeFileSync(`q${String(f).padStart(4, '0')}.png`, await shot(f, 'png'))
} else {
  const total = await evaluate('window.TOTAL')
  const ff = spawn(FF, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'inherit', 'inherit'] })
  for (let f = 0; f < total; f++) {
    const buf = await shot(f)
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
    if (f % 100 === 0) console.log('quadro', f)
  }
  ff.stdin.end()
  await new Promise((r) => ff.on('close', r))
}
ws.close()
// Espera o Chrome sair para apagar o perfil temporário (no Windows ele segura os arquivos).
await new Promise((resolve) => { chrome.once('exit', resolve); chrome.kill() })
try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }) } catch {}
