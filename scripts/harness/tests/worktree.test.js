import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { init } from '../src/init.js'
import { startTask, finishTask } from '../src/lib/pipeline.js'
import {
  startWorktree,
  finishWorktree,
  listWorktrees,
  pruneWorktrees
} from '../src/lib/worktree.js'
import { tmpdir, write } from './helpers.js'
import { execFileSync } from 'node:child_process'

const TASK = `# Task: Ajustar main
## Agente: \`coordinator\`
## Módulo: —
## Feature: —
## Escopo (arquivos que esta task vai tocar):
- \`src/main.js\`
## Depende de: [ ] —
## Contexto para ler: —
## Skills a carregar: —
## O que já existe: —
## O que criar:
- mudança em src/main.js
## Especificação: —
## Critério de conclusão:
- [ ] ok
## Complexidade: baixa
`

async function makeProject() {
  const root = path.join(tmpdir(), 'worktree-projeto')
  await init([root, '--profile', 'script', '--git'])
  fs.mkdirSync(path.join(root, 'tasks', 'queue'), { recursive: true })
  fs.writeFileSync(path.join(root, 'tasks', 'queue', '01-ajustar-main.md'), TASK)
  startTask(root, '01')
  return root
}

function scopedTask(title, paths) {
  return `# Task: ${title}
## Agente: \`coordinator\`
## Módulo: —
## Feature: —
## Escopo (arquivos que esta task vai tocar):
${paths.map((p) => `- \`${p}\``).join('\n')}
## Depende de: [ ] —
## Contexto para ler: —
## Skills a carregar: —
## O que já existe: —
## O que criar:
- mudança em ${paths.join(', ')}
## Especificação: —
## Critério de conclusão:
- [ ] ok
## Complexidade: baixa
`
}

function commitAll(root, message) {
  execFileSync('git', ['add', '-A'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['commit', '-qm', message], { cwd: root, stdio: 'ignore' })
}

test('worktree: start cria árvore e branch; finish mergeia, conclui e limpa', async () => {
  const root = await makeProject()

  const started = startWorktree(root, '01')
  assert.ok(fs.existsSync(started.dir), 'worktree não criada')
  assert.equal(started.entry.branch, 'task/01-ajustar-main')
  assert.equal(listWorktrees(root).length, 1)

  fs.appendFileSync(path.join(started.dir, 'src', 'main.js'), '\n// ajuste da task\n')

  const res = finishWorktree(root, '01', { handoff: 'ajuste concluído' })
  assert.equal(res.finished.ok, true)
  assert.ok(!fs.existsSync(started.dir), 'worktree deveria ter sido removida')
  assert.equal(listWorktrees(root).length, 0)
  assert.ok(fs.existsSync(path.join(root, 'tasks', 'done', '01-ajustar-main.md')))

  const merged = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8')
  assert.match(merged, /ajuste da task/)

  const subject = execFileSync('git', ['log', '-1', '--format=%s'], {
    cwd: root,
    encoding: 'utf8'
  }).trim()
  assert.equal(subject, 'feat(task-01): ajustar main')
})

test('worktree: exige task ativa e prune limpa registro órfão', async () => {
  const root = path.join(tmpdir(), 'worktree-erros')
  await init([root, '--profile', 'script', '--git'])

  assert.throws(() => startWorktree(root, '99'), /task não está ativa/)

  fs.mkdirSync(path.join(root, 'tasks', 'queue'), { recursive: true })
  fs.writeFileSync(path.join(root, 'tasks', 'queue', '01-ajustar-main.md'), TASK)
  startTask(root, '01')
  const started = startWorktree(root, '01')

  fs.rmSync(started.dir, { recursive: true, force: true })
  const removed = pruneWorktrees(root)
  assert.equal(removed.length, 1)
  assert.equal(listWorktrees(root).length, 0)
  const branches = execFileSync('git', ['branch', '--list', 'task/01-*'], { cwd: root, encoding: 'utf8' })
  assert.equal(branches.trim(), '', 'branch órfã deveria ser removida')
})

test('worktree: arquivo fora do escopo bloqueia o merge', async () => {
  const root = await makeProject()
  const started = startWorktree(root, '01')

  fs.writeFileSync(path.join(started.dir, 'fora-do-escopo.js'), 'x\n')
  assert.throws(() => finishWorktree(root, '01', { skipGates: true }), /fora do escopo/)

  assert.ok(!fs.existsSync(path.join(root, 'fora-do-escopo.js')), 'não deveria mergear')
  assert.ok(fs.existsSync(path.join(root, 'tasks/active/01-ajustar-main.md')), 'task deve seguir ativa')
  assert.ok(fs.existsSync(started.dir), 'worktree deve ser preservada')
})

test('worktree: segunda task do lote finaliza com a base já avançada', async () => {
  const root = path.join(tmpdir(), 'worktree-lote')
  await init([root, '--profile', 'script', '--git'])
  write(root, 'src/a.js', '// a\n')
  write(root, 'src/b.js', '// b\n')
  commitAll(root, 'chore: arquivos das tasks')

  fs.mkdirSync(path.join(root, 'tasks', 'queue'), { recursive: true })
  fs.writeFileSync(path.join(root, 'tasks', 'queue', '01-primeira.md'), scopedTask('Primeira', ['src/a.js']))
  fs.writeFileSync(path.join(root, 'tasks', 'queue', '02-segunda.md'), scopedTask('Segunda', ['src/b.js']))
  assert.equal(startTask(root, '01').ok, true)
  assert.equal(startTask(root, '02').ok, true)

  const w1 = startWorktree(root, '01')
  const w2 = startWorktree(root, '02')

  fs.appendFileSync(path.join(w1.dir, 'src', 'a.js'), '// feito na primeira\n')
  finishWorktree(root, '01', { skipGates: true, handoff: 'primeira' })

  fs.appendFileSync(path.join(w2.dir, 'src', 'b.js'), '// feito na segunda\n')
  const res = finishWorktree(root, '02', { skipGates: true, handoff: 'segunda' })
  assert.equal(res.finished.ok, true)
  assert.ok(!fs.existsSync(w2.dir), 'worktree da segunda deveria ser removida')
})

test('worktree: finish limpa mesmo com node_modules e arquivo gerado', async () => {
  const root = path.join(tmpdir(), 'worktree-limpeza')
  await init([root, '--profile', 'script', '--git'])

  // Gate de merge que suja a worktree depois do commit automático — como um
  // build que reescreve next-env.d.ts.
  write(root, 'scripts/sujar.js', "import fs from 'node:fs'\nfs.appendFileSync('src/main.js', '// gerado\\n')\n")
  const pkgPath = path.join(root, 'package.json')
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  pkg.scripts.sujar = 'node ./scripts/sujar.js'
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
  const cfgPath = path.join(root, 'harness.json')
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
  cfg.gates = { ...(cfg.gates ?? {}), finish: [], merge: ['sujar'] }
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n')
  commitAll(root, 'chore: gate que suja a worktree')

  fs.mkdirSync(path.join(root, 'tasks', 'queue'), { recursive: true })
  fs.writeFileSync(path.join(root, 'tasks', 'queue', '01-limpar.md'), scopedTask('Limpar', ['src/main.js']))
  assert.equal(startTask(root, '01').ok, true)

  const started = startWorktree(root, '01')
  fs.appendFileSync(path.join(started.dir, 'src', 'main.js'), '// tarefa\n')
  fs.mkdirSync(path.join(started.dir, 'node_modules', 'pacote'), { recursive: true })
  fs.writeFileSync(path.join(started.dir, 'node_modules', 'pacote', 'index.js'), 'x\n')

  const res = finishWorktree(root, '01')
  assert.equal(res.finished.ok, true)
  assert.ok(!fs.existsSync(started.dir), 'worktree deveria ter sido removida')
  assert.equal(listWorktrees(root).length, 0)
  const branches = execFileSync('git', ['branch', '--list', 'task/01-*'], { cwd: root, encoding: 'utf8' })
  assert.equal(branches.trim(), '', 'branch órfã deveria ser removida')
})

test('worktree: build que reescreve next-env.d.ts não reprova o escopo', async () => {
  const root = path.join(tmpdir(), 'worktree-gerado')
  await init([root, '--profile', 'script', '--git'])
  write(root, 'apps/web/next-env.d.ts', '/// <reference types="next" />\n')
  commitAll(root, 'chore: next-env versionado')

  fs.mkdirSync(path.join(root, 'tasks', 'queue'), { recursive: true })
  fs.writeFileSync(path.join(root, 'tasks', 'queue', '01-gerado.md'), scopedTask('Gerado', ['src/main.js']))
  assert.equal(startTask(root, '01').ok, true)

  const started = startWorktree(root, '01')
  fs.appendFileSync(path.join(started.dir, 'src', 'main.js'), '// ajuste da task\n')
  // Build roda antes do finish e deixa o arquivo gerado sujo na worktree;
  // o commit automático do finish não pode reprovar o escopo por causa dele.
  fs.writeFileSync(
    path.join(started.dir, 'apps', 'web', 'next-env.d.ts'),
    '/// <reference types="next" />\n// reescrito pelo build\n'
  )

  const res = finishWorktree(root, '01', { skipGates: true })
  assert.equal(res.finished.ok, true)
  assert.ok(!fs.existsSync(started.dir), 'worktree deveria ter sido removida')
  assert.ok(fs.existsSync(path.join(root, 'tasks', 'done', '01-gerado.md')))
})

test('finish: next-env.d.ts reescrito pelo build não conta como fora do escopo', async () => {
  const root = path.join(tmpdir(), 'pipeline-gerado')
  await init([root, '--profile', 'script', '--git'])
  write(root, 'apps/web/next-env.d.ts', '/// <reference types="next" />\n')
  commitAll(root, 'chore: next-env versionado')

  fs.mkdirSync(path.join(root, 'tasks', 'queue'), { recursive: true })
  fs.writeFileSync(path.join(root, 'tasks', 'queue', '01-gerado.md'), scopedTask('Gerado', ['src/main.js']))
  assert.equal(startTask(root, '01').ok, true)

  fs.appendFileSync(path.join(root, 'src', 'main.js'), '// ajuste da task\n')
  fs.writeFileSync(
    path.join(root, 'apps', 'web', 'next-env.d.ts'),
    '/// <reference types="next" />\n// reescrito pelo build\n'
  )

  const res = finishTask(root, '01')
  assert.equal(res.ok, true)
  assert.ok(fs.existsSync(path.join(root, 'tasks', 'done', '01-gerado.md')))
})
