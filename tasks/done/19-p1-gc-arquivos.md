# Task: P1 — Limpeza de temporários, exports e órfãos
## Agente: `backend`
## Módulo: `render`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: fix
## Escopo:
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/routes.ts`
- `apps/api/src/modules/render/repository.ts`
- `apps/api/src/modules/render/cleanup.spec.ts`
## Depende de: [ ] 18-p1-validacao-timeline.md
## O que criar:
- Remover `cap-*.txt`/`ov-*.txt` em `finally` e exports antigos ao refazer/apagar render.
- Apagar o diretório `exports/<contentId>` quando o conteúdo for removido e não houver job ativo; job de retenção de `agent_runs` antigos.
- Teste de limpeza dos temporários após render com sucesso e com erro.
## Critério de conclusão:
- [ ] nenhum `cap-*`/`ov-*` fica para trás
- [ ] exports de conteúdo removido são apagados
- [ ] teste de GC verde
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 19 --handoff "<resumo>"`
