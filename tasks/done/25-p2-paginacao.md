# Task: P2 — Paginação e limites de listagem
## Agente: `backend`
## Módulo: `assets`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## Escopo:
- `apps/api/src/modules/assets/routes.ts`
- `apps/api/src/modules/assets/repository.ts`
- `apps/api/src/modules/assets/routes.spec.ts`
- `apps/api/src/modules/orchestration/routes.ts`
- `apps/api/src/modules/orchestration/repository.ts`
- `apps/api/src/modules/orchestration/routes.spec.ts`
## Depende de: [ ] 24-p2-supply-chain.md
## O que criar:
- `limit`/`offset` validados (máx. 100) em assets e agent-runs, com default seguro.
- Resposta continua array (compatível) e ordenação estável; teste de limite/offset.
## Critério de conclusão:
- [ ] listagens não devolvem tudo por padrão
- [ ] `limit` inválido retorna 400
- [ ] testes verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 25 --handoff "<resumo>"`
