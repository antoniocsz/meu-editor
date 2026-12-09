import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const LOG_TAIL_LINES = 60

export interface ServiceSpec {
  name: string
  cwd: string
  args: string[]
  env: NodeJS.ProcessEnv
  logFile: string
}

export interface Service {
  name: string
  child: ChildProcess
  tail: () => string
}

/** Porta livre no loopback: evita conflito com um `pnpm dev` já aberto (3000/3001). */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolve(port))
    })
  })
}

/**
 * Sobe o serviço com o Node embutido no Electron (`ELECTRON_RUN_AS_NODE`): o app não depende
 * de Node instalado na máquina e o `node:sqlite` da API é o mesmo nos dois modos.
 */
export function startService(spec: ServiceSpec, onExit: (code: number | null) => void): Service {
  fs.mkdirSync(path.dirname(spec.logFile), { recursive: true })
  const log = fs.createWriteStream(spec.logFile, { flags: 'w' })
  const lines: string[] = []
  const child = spawn(process.execPath, spec.args, {
    cwd: spec.cwd,
    env: { ...process.env, ...spec.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  })

  const capture = (chunk: Buffer) => {
    log.write(chunk)
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (!line.trim()) continue
      lines.push(line)
      if (lines.length > LOG_TAIL_LINES) lines.shift()
    }
  }
  child.stdout?.on('data', capture)
  child.stderr?.on('data', capture)
  child.on('exit', (code) => {
    log.end()
    onExit(code)
  })

  return { name: spec.name, child, tail: () => lines.join('\n') }
}

export async function waitForHttp(url: string, timeoutMs: number, isAlive: () => boolean) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!isAlive()) throw new Error(`o serviço parou antes de responder em ${url}`)
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) })
      if (res.status < 500) return
    } catch {
      // ainda subindo
    }
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw new Error(`tempo esgotado esperando ${url}`)
}

/** Encerra a árvore inteira: `next dev` e o `tsx` criam processos filhos. */
export function stopService(service: Service) {
  const pid = service.child.pid
  if (pid === undefined || service.child.exitCode !== null) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true })
  } else {
    service.child.kill('SIGTERM')
  }
}
