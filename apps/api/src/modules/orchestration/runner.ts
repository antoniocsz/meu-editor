import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import type { AgentModel, AgentSkill, AgentSkillCategory } from '@saas/contracts'
import { AGENT_MODELS } from '@saas/contracts'

export interface AgentRunnerInput {
  skill: string
  prompt: string
  model: AgentModel
  /** Contexto read-only da edição; entra no prompt mas nunca no histórico. */
  context?: string
  /**
   * Caminhos absolutos de imagens anexadas (`--file`). O anexo vai junto na mensagem; o
   * modelo precisa ser multimodal para enxergá-lo.
   */
  attachments?: string[]
}

export interface AgentRunnerOutput {
  output: string
  error: string | null
}

export const MAX_PROMPT_CHARS = 8000
export const MAX_FULL_PROMPT_CHARS = 16000
export const CONTEXT_TRUNCATED_MARKER = '[…contexto truncado]'

/** Orçamento do estúdio: agente 180s + provider de imagem 180s = 360s no cliente HTTP. */
export const AGENT_TIMEOUT_MS = 180_000

/** Equivalente ao antigo `maxBuffer` do `spawnSync`. */
const MAX_AGENT_OUTPUT_BYTES = 10 * 1024 * 1024

/** Teto defensivo de anexos por execução; o MVP usa uma referência. */
export const MAX_AGENT_ATTACHMENTS = 4

const NO_TOOLS_RULE =
  'Não use ferramentas (read/write/bash/web). Responda apenas com o conteúdo solicitado, ' +
  'em texto puro e no idioma do pedido.'

const CONTEXT_HEADING = 'Contexto da edição:\n'

const SAFE_ENV_KEYS = [
  'PATH', 'Path', 'PATHEXT', 'SystemRoot', 'ComSpec',
  'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA',
  'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_CACHE_HOME',
  'TEMP', 'TMP', 'LANG', 'LC_ALL', 'SHELL', 'PWD'
]

/** Ambiente mínimo para o agente: nunca herda chaves de provider/segredos. */
export function safeEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const key of SAFE_ENV_KEYS) {
    const value = process.env[key]
    if (value !== undefined) env[key] = value
  }
  return env
}

/** Executável real do OpenCode (evita depender do shim .cmd no Windows). */
export function resolveOpencodeBin(): string {
  if (process.env.OPENCODE_BIN) return process.env.OPENCODE_BIN
  if (process.platform === 'win32' && process.env.APPDATA) {
    const exe = path.join(
      process.env.APPDATA,
      'npm',
      'node_modules',
      '@opencode',
      'cli',
      'bin',
      'opencode.exe'
    )
    if (fs.existsSync(exe)) return exe
  }
  return 'opencode'
}

export function projectRoot() {
  let dir = process.cwd()
  for (;;) {
    if (fs.existsSync(path.join(dir, '.opencode')) || fs.existsSync(path.join(dir, 'AGENTS.md'))) {
      return dir
    }
    const parent = path.dirname(dir)
    if (parent === dir) return process.cwd()
    dir = parent
  }
}

export function skillsDir() {
  return path.join(projectRoot(), '.opencode', 'skill')
}

function skillCategory(raw: string): AgentSkillCategory {
  const value = raw.match(/^category:\s*(.+)$/m)?.[1]?.trim()
  return value === 'dev' || value === 'content' ? value : 'content'
}

/**
 * Lista as skills do projeto. Sem `category`, devolve todas; com `category`,
 * filtra pelo frontmatter (`content` é o default de quem não declara).
 * `dir` existe para testar com um diretório temporário.
 */
export function listAgentSkills(
  options: { category?: AgentSkillCategory; dir?: string } = {}
): AgentSkill[] {
  const dir = options.dir ?? skillsDir()
  if (!fs.existsSync(dir)) return []
  const skills = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const file = path.join(dir, entry.name, 'SKILL.md')
      if (!fs.existsSync(file)) return null
      const raw = fs.readFileSync(file, 'utf8')
      const description = raw.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? ''
      const name = raw.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? entry.name
      return { id: entry.name, name, description, category: skillCategory(raw) }
    })
    .filter((skill): skill is AgentSkill => skill !== null)
    .sort((a, b) => a.name.localeCompare(b.name))
  return options.category ? skills.filter((skill) => skill.category === options.category) : skills
}

export function readSkillInstructions(skill: string) {
  const file = path.join(skillsDir(), skill, 'SKILL.md')
  if (!fs.existsSync(file)) return ''
  const raw = fs.readFileSync(file, 'utf8')
  // Remove o frontmatter YAML: o prompt nao pode comecar com "---",
  // senao o CLI do OpenCode interpreta como flags.
  const withoutFrontmatter = raw.startsWith('---') ? raw.slice(raw.indexOf('---', 3) + 3) : raw
  return withoutFrontmatter.trim()
}

/** Corta o contexto no orçamento disponível, sinalizando o corte. Nunca toca no prompt. */
export function truncateContext(context: string, budget: number): string {
  if (context.length <= budget) return context
  if (budget <= CONTEXT_TRUNCATED_MARKER.length) return ''
  const cut = context.slice(0, budget - CONTEXT_TRUNCATED_MARKER.length - 1).trimEnd()
  return `${cut}\n${CONTEXT_TRUNCATED_MARKER}`
}

/**
 * Monta o prompt completo: instruções da skill + regra de não usar ferramentas +
 * contexto da edição (truncado em MAX_FULL_PROMPT_CHARS) + pedido do usuário.
 */
export function buildFullPrompt(input: {
  instructions: string
  prompt: string
  context?: string | undefined
}): string {
  const header = `${input.instructions}\n\n${NO_TOOLS_RULE}\n\n`
  const request = `Pedido do usuário:\n${input.prompt}`
  const context = input.context?.trim()
  if (!context) return `${header}${request}`

  const budget = MAX_FULL_PROMPT_CHARS - header.length - CONTEXT_HEADING.length - 2 - request.length
  const fitted = truncateContext(context, budget)
  if (!fitted) return `${header}${request}`

  return `${header}${CONTEXT_HEADING}${fitted}\n\n${request}`
}

function extractText(stdout: string) {
  const chunks: string[] = []
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('{')) continue
    try {
      const event = JSON.parse(trimmed) as Record<string, unknown>
      const part = event.part as Record<string, unknown> | undefined
      const text =
        (typeof event.text === 'string' && event.text) ||
        (typeof part?.text === 'string' && part.text) ||
        (typeof event.content === 'string' && event.content) ||
        (typeof event.message === 'string' && event.message)
      if (text) chunks.push(text)
    } catch {
      // linha não-JSON: ignora
    }
  }
  return chunks.join('\n').trim()
}

export interface AgentProcessInput {
  /** Executável do agente. */
  bin: string
  args: string[]
  /** Teto de execução; ao estourar, o processo é morto com SIGKILL. */
  timeoutMs: number
}

function timeoutMessage(timeoutMs: number) {
  return `timeout ao executar o agente após ${timeoutMs / 1000}s`
}

/**
 * Roda a CLI do agente sem bloquear o event loop (`spawn` + Promise no lugar de `spawnSync`).
 * Buffers são locais à chamada: duas gerações simultâneas não compartilham saída.
 */
export function runAgentProcess(input: AgentProcessInput): Promise<AgentRunnerOutput> {
  return new Promise<AgentRunnerOutput>((resolve) => {
    const child = spawn(input.bin, input.args, {
      cwd: projectRoot(),
      shell: false,
      env: safeEnv(),
      // stdin ignorado porque o CLI espera EOF para responder (com pipe ele fica parado).
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    })

    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    let bytes = 0
    let settled = false

    // Declaração hoisted: o timer só existe depois, mas `finish` só roda em callback.
    function finish(output: string, error: string | null) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      child.stdout?.off('data', onStdout)
      child.stderr?.off('data', onStderr)
      resolve({ output, error })
    }

    const collect = (target: Buffer[], chunk: Buffer) => {
      bytes += chunk.length
      if (bytes > MAX_AGENT_OUTPUT_BYTES) {
        child.kill('SIGKILL')
        finish('', `saída do agente excedeu ${MAX_AGENT_OUTPUT_BYTES} bytes`)
        return
      }
      target.push(chunk)
    }
    const onStdout = (chunk: Buffer) => collect(stdout, chunk)
    const onStderr = (chunk: Buffer) => collect(stderr, chunk)

    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      finish('', timeoutMessage(input.timeoutMs))
    }, input.timeoutMs)

    child.stdout?.on('data', onStdout)
    child.stderr?.on('data', onStderr)

    child.on('error', (error) => finish('', error.message))
    child.on('close', (code) => {
      const out = Buffer.concat(stdout).toString('utf8')
      const err = Buffer.concat(stderr).toString('utf8')
      if (code === 0) {
        const extracted = extractText(out)
        finish(extracted || out.trim(), null)
        return
      }
      finish(out.trim(), (err || out || `opencode saiu com código ${code}`).slice(0, 2000))
    })
  })
}

/**
 * Monta os argumentos do `opencode run`: flags, um `--file <caminho>` por anexo e o prompt
 * como último argumento posicional. Sem anexo a lista é exatamente a de antes.
 */
export function buildAgentArgs(input: {
  model: AgentModel
  prompt: string
  attachments?: string[] | undefined
}): string[] {
  const attachments = (input.attachments ?? [])
    .map((file) => file.trim())
    .filter(Boolean)
    .slice(0, MAX_AGENT_ATTACHMENTS)

  return [
    'run',
    '--agent',
    'content-writer',
    '--model',
    AGENT_MODELS[input.model],
    '--format',
    'json',
    ...attachments.flatMap((file) => ['--file', file]),
    input.prompt
  ]
}

export async function runAgent(input: AgentRunnerInput): Promise<AgentRunnerOutput> {
  if (!input.prompt.trim()) return { output: '', error: 'prompt vazio' }
  if (input.prompt.length > MAX_PROMPT_CHARS) {
    return { output: '', error: `prompt muito longo (máx ${MAX_PROMPT_CHARS} caracteres)` }
  }
  if (process.env.ORCHESTRATOR === 'mock') {
    const contextNote = input.context?.trim() ? ` [contexto:${input.context.trim().length}]` : ''
    return { output: `[mock:${input.skill}:${input.model}]${contextNote} ${input.prompt}`, error: null }
  }

  const instructions = readSkillInstructions(input.skill)
  const fullPrompt = buildFullPrompt({
    instructions,
    prompt: input.prompt,
    context: input.context
  })

  return runAgentProcess({
    bin: resolveOpencodeBin(),
    args: buildAgentArgs({
      model: input.model,
      prompt: fullPrompt,
      attachments: input.attachments
    }),
    timeoutMs: AGENT_TIMEOUT_MS
  })
}
