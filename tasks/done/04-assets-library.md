# Task: Biblioteca de assets
## Agente: `fullstack`
## Módulo: `packages/modules/assets`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## ACs: AC-3
## Escopo:
- `apps/api/src/modules/assets/`
- `apps/api/src/storage/`
- `apps/api/src/server.ts`
- `apps/api/package.json`
- `apps/web/src/app/assets/`
- `apps/web/src/app/page.tsx`
- `packages/contracts/src/assets.ts`
- `packages/contracts/src/index.ts`
- `pnpm-lock.yaml`
## Depende de: [ ] `01-studio-core.md`, `02-web-shell.md`
## O que criar:
- Upload multipart, metadados (tipo/dimensões/duração/tags) e biblioteca com filtros.
- Arquivos em filesystem; nada de blob no SQLite.
## Critério de conclusão:
- [ ] upload e listagem de assets
- [ ] validação de tipo/tamanho e limpeza de arquivos órfãos
## Ao terminar: rodar `pnpm harness finish 04-assets-library.md --handoff "<resumo>"`
## Complexidade: média

## Baseline (git)
- packages/contracts/src/index.ts
- packages/contracts/src/assets.ts
