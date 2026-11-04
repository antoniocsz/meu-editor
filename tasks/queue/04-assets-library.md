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
- `apps/web/src/app/(studio)/assets/`
- `packages/contracts/src/assets.ts`
## Depende de: [ ] `01-studio-core.md`, `02-web-shell.md`
## O que criar:
- Upload multipart, metadados (tipo/dimensões/duração/tags) e biblioteca com filtros.
- Arquivos em filesystem; nada de blob no SQLite.
## Critério de conclusão:
- [ ] upload e listagem de assets
- [ ] validação de tipo/tamanho e limpeza de arquivos órfãos
## Ao terminar: rodar `pnpm harness finish 04-assets-library.md --handoff "<resumo>"`
## Complexidade: média
