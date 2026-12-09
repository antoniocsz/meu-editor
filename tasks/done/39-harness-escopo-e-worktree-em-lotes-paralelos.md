# Task: harness: escopo e worktree em lotes paralelos
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: fix
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `scripts/harness/src/lib/tasks.js`
- `scripts/harness/src/lib/worktree.js`
- `scripts/harness/src/lib/pipeline.js`
- `scripts/harness/tests/tasks.test.js`
- `scripts/harness/tests/worktree.test.js`
- `scripts/harness/tests/pipeline.test.js`
## Depende de: [ ] `-`
## Contexto para ler: scripts/harness/package.json + scripts/harness/tests/helpers.js
## Skills a carregar: codegen.md + backend.md + testing.md
## O que já existe:
Falhas observadas na execução real de 3 lotes (6 tasks mergeadas) nesta sessão. Todas custaram retrabalho manual.

1. **Parser de `## Escopo` engole anotação** — `tasks.js:62-67` faz `p.replace(/^`|`$/g,'')`, que só remove crase nas pontas. Um bullet terminando em `` `.../context.ts` (novo) `` mantém `` `context.ts` (novo) `` como path, então o arquivo real aparece como "fora do escopo" e o merge é bloqueado.
2. **Escopo validado antes do rebase** — `worktree.js:177-207` compara `diffNames(wt, base, 'HEAD')` enquanto `base` (`master`) avança com o merge da task anterior do mesmo lote. A segunda task passa a "aparecer" removendo os arquivos da primeira → merge bloqueado. O rebase acontece depois (`:202`), tarde demais.
3. **`finish` da task no repo principal usa baseline defasado** — `pipeline.js:134-163` usa `startHead` do evento `started`; commits de outras tasks mergeados depois entram no diff e reprovam a conclusão. Foi necessário `requeue → start → finish` para passar.
4. **Limpeza da worktree falha sempre** — `git worktree remove` recusa quando há `node_modules`/arquivo gerado (`next-env.d.ts`). Falhou em 6 de 6 finishes, deixando worktree e branch órfãs para limpeza manual com `--force`.

## O que criar:
- `tasks.js` → extrair o path do primeiro trecho entre crases quando o bullet tem crase; sem crase, remover anotações entre parênteses e texto após o path. Aceitar `[ ]`/`[x]` no início e espaços.
- `worktree.js` → validar o escopo contra o **merge-base** (`git merge-base base HEAD`) em vez do ref `base` móvel; manter a regra de que commit local conta (não dá para "esconder" arquivo em commit). Rebase continua depois da validação.
- `pipeline.js` → ao calcular `changed`, desconsiderar arquivos de commits de **outras** tasks no intervalo `startHead..HEAD` (o squash merge carrega `task-<n>` no assunto; usar isso para separar).
- `worktree.js` → se `worktree remove` falhar, repetir com `--force` e, se o diretório persistir, remover via `fs.rmSync(..., { recursive: true, force: true })` + `git worktree prune`. Só depois de merge confirmado.

## Especificação:
- Compatibilidade: tasks antigas em `tasks/done/` continuam parseando; nenhum campo novo obrigatório.
- Não mudar a semântica de bloqueio: arquivo realmente fora do escopo continua bloqueando o merge.
- Não alterar o comportamento de `--keep` nem de `--skip-gates`.
- Cada defeito precisa de teste de regressão em `scripts/harness/tests` (os testes rodam com `node --test`, banco temporário por `helpers.js`).
- Nada de dependência nova.

## Critério de conclusão:
- [ ] Bullet `- \`a/b.ts\` (novo)` resolve para `a/b.ts` (teste)
- [ ] Duas tasks em sequência: a segunda passa no `worktree finish` sem rebase manual (teste com repo git temporário)
- [ ] `finish` da segunda task não reprova por arquivos da primeira (teste em `pipeline.test.js`)
- [ ] `worktree finish` com `node_modules` na worktree termina sem erro e sem deixar diretório/branch órfãos
- [ ] `node --test scripts/harness/tests` passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 39-harness-escopo-e-worktree-em-lotes-paralelos.md`
## Complexidade: alta

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/done/37-responsivo-do-formulario-gerar-arte.md
- tasks/done/38-sidebar-com-navegacao-do-sistema.md
- tasks/queue/39-harness-escopo-e-worktree-em-lotes-paralelos.md
- tasks/queue/40-configuracao-do-provider-openai-por-env.md
