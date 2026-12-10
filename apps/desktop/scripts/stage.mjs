// Monta apps/desktop/stage/ com tudo que o app instalado precisa, sem o repositório:
//   web/      servidor standalone do Next (+ .next/static e public)
//   api/      API num arquivo só (esbuild) + FFmpeg/FFprobe para win32-x64
//   project/  skills do OpenCode (.opencode) usadas pelos assistentes
// O electron-builder copia esses diretórios para resources/ (electron-builder.yml).
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'esbuild'

const desktopDir = path.resolve(import.meta.dirname, '..')
const repoRoot = path.resolve(desktopDir, '..', '..')
const webDir = path.join(repoRoot, 'apps', 'web')
const apiDir = path.join(repoRoot, 'apps', 'api')
const stage = path.join(desktopDir, 'stage')

const step = (text) => console.log(`\n▶ ${text}`)
const copy = (from, to) => fs.cpSync(from, to, { recursive: true, dereference: true })

/** `.pnpm/<nome>@<versão>/node_modules/<nome>` → `<destino>/<nome>`, em ordem de versão. */
function hoistPnpm(pnpmDir, target) {
  const entries = fs.readdirSync(pnpmDir).filter((entry) => entry !== 'node_modules')
  entries.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  for (const entry of entries) {
    // "@img+colour@1.1.0" → "@img/colour"; "next@16.4.5_…" → "next"
    const name = entry.replace(/^(@[^+]+)\+/, '$1/').replace(/(.)@.*$/, '$1')
    const from = path.join(pnpmDir, entry, 'node_modules', name)
    if (!fs.existsSync(from)) continue
    const to = path.join(target, name)
    fs.rmSync(to, { recursive: true, force: true })
    copy(from, to)
  }
}

fs.rmSync(stage, { recursive: true, force: true })
fs.mkdirSync(stage, { recursive: true })

step('Build da web (Next standalone)')
execSync('pnpm --filter @saas/app-web build', { cwd: repoRoot, stdio: 'inherit' })
const standalone = path.join(webDir, '.next', 'standalone')
// O standalone sai no layout do pnpm (.pnpm + links simbólicos), que o instalador não preserva.
// Copia o código sem node_modules e achata as dependências: cada pacote de .pnpm vai para a raiz
// de web/node_modules (a versão mais nova vence), como num install com node_modules hoisted.
fs.cpSync(standalone, path.join(stage, 'web'), {
  recursive: true,
  filter: (source) => path.basename(source) !== 'node_modules'
})
hoistPnpm(path.join(standalone, 'node_modules', '.pnpm'), path.join(stage, 'web', 'node_modules'))
copy(path.join(webDir, '.next', 'static'), path.join(stage, 'web', 'apps', 'web', '.next', 'static'))
if (fs.existsSync(path.join(webDir, 'public'))) {
  copy(path.join(webDir, 'public'), path.join(stage, 'web', 'apps', 'web', 'public'))
}

step('API num arquivo (esbuild)')
await build({
  entryPoints: [path.join(apiDir, 'src', 'server.ts')],
  outfile: path.join(stage, 'api', 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Os binários ficam ao lado do index.js de cada pacote: vão inteiros para api/node_modules.
  external: ['ffmpeg-static', 'ffprobe-static'],
  // Dependências CommonJS empacotadas em ESM ainda chamam require().
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);"
  },
  logLevel: 'warning'
})
fs.writeFileSync(path.join(stage, 'api', 'package.json'), JSON.stringify({ type: 'module' }, null, 2))

const apiModules = path.join(stage, 'api', 'node_modules')
const ffmpegDir = fs.realpathSync(path.join(apiDir, 'node_modules', 'ffmpeg-static'))
for (const file of ['index.js', 'package.json', 'ffmpeg.exe', 'ffmpeg.exe.LICENSE']) {
  copy(path.join(ffmpegDir, file), path.join(apiModules, 'ffmpeg-static', file))
}
const ffprobeDir = fs.realpathSync(path.join(apiDir, 'node_modules', 'ffprobe-static'))
for (const file of ['index.js', 'package.json', 'LICENSE']) {
  if (fs.existsSync(path.join(ffprobeDir, file))) {
    copy(path.join(ffprobeDir, file), path.join(apiModules, 'ffprobe-static', file))
  }
}
// Só Windows x64: o pacote traz binários de todas as plataformas (~330 MB).
copy(
  path.join(ffprobeDir, 'bin', 'win32', 'x64'),
  path.join(apiModules, 'ffprobe-static', 'bin', 'win32', 'x64')
)

step('Skills dos assistentes (.opencode)')
copy(path.join(repoRoot, '.opencode'), path.join(stage, 'project', '.opencode'))
// Sem as instruções de desenvolvimento do repositório (AGENTS.md): só as skills de conteúdo.
fs.writeFileSync(
  path.join(stage, 'project', 'opencode.json'),
  JSON.stringify({ $schema: 'https://opencode.ai/config.json' }, null, 2)
)

const size = (dir) =>
  fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .reduce((total, entry) => total + fs.statSync(path.join(entry.parentPath, entry.name)).size, 0)
for (const part of ['web', 'api', 'project']) {
  console.log(`  ${part.padEnd(8)} ${(size(path.join(stage, part)) / 1024 / 1024).toFixed(1)} MB`)
}
console.log('\n✓ stage pronto em apps/desktop/stage')
