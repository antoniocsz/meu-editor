# Task: P1 — Fila de render assíncrona e recuperação
## Agente: `backend`
## Módulo: `render`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: fix
## Escopo:
- `apps/api/src/modules/render/queue.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/routes.ts`
- `apps/api/src/modules/render/repository.ts`
- `apps/api/src/modules/render/routes.spec.ts`
- `apps/api/src/modules/render/queue.spec.ts`
- `apps/api/src/server.ts`
- `tests/e2e/studio-flow.ts`
## Depende de: [x] 14-p0-exclusao-segura.md
## O que criar:
- Fila com concorrência 1, timeout por job (kill da árvore), retorno 202 e deduplicação de job ativo por conteúdo+formato.
- Recuperação no boot: jobs `running` viram `error`; shutdown marca jobs ativos como interrompidos e mata FFmpeg.
- Nunca rodar `spawn` bloqueante no handler; callbacks de banco protegidos.
## Critério de conclusão:
- [ ] POST responde 202 imediatamente e o job conclui em background
- [ ] restart não deixa job preso em `running`
- [ ] timeout/erro do FFmpeg marca `error` com mensagem
- [ ] testes e e2e verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 15 --handoff "<resumo>"`

## Baseline (git)
- apps/web/next-env.d.ts
- tasks/queue/15-p1-fila-render.md
- tasks/queue/16-p1-audio-e-normalizacao.md
- tasks/queue/17-p1-asset-metadados.md
- tasks/queue/18-p1-validacao-timeline.md
- tasks/queue/19-p1-gc-arquivos.md
- tasks/queue/20-p1-tema-shell-shadcn.md
- tasks/queue/21-p1-timeline-ux-nielsen.md
