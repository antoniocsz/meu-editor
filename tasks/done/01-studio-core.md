# Task: Núcleo do estúdio (schema + API CRUD)
## Agente: `backend`
## Módulo: `packages/modules/studio`
## Feature: studio-mvp
## Prioridade: P0
## Tipo: feat
## ACs: AC-1
## Escopo:
- `apps/api/src/modules/studio/`
- `apps/api/src/storage/`
- `apps/api/src/server.ts`
- `apps/api/src/server.spec.ts`
- `apps/api/src/cache.ts`
- `packages/contracts/src/studio.ts`
- `packages/contracts/src/index.ts`
- `apps/api/package.json`
- `pnpm-lock.yaml`
- `.gitignore`
- `vitest.config.ts`
## Depende de: [ ] —
## Contexto para ler: context/project/domain-model.md, stack.md
## O que criar:
- Schema SQLite (brand, product, campaign, content) + repositórios.
- Rotas CRUD em Fastify + validação (zod/typebox) e contratos compartilhados.
- Storage local `data/projects/<id>/` para assets futuros.
## Critério de conclusão:
- [ ] CRUD de brand/product/campaign/content via API
- [ ] contratos e testes da API
- [ ] `pnpm typecheck` e `pnpm test` verdes
## Ao terminar: rodar `pnpm harness finish 01-studio-core.md --handoff "<resumo>"`
## Complexidade: alta

## Baseline (git)
- tasks/queue/01-studio-core.md
- context/sessions/2026-11-03-context-interview-concluida-single-user-.md
