# Task: Shell web do estúdio
## Agente: `frontend`
## Módulo: `packages/modules/studio`
## Feature: studio-mvp
## Prioridade: P0
## Tipo: feat
## ACs: AC-1
## Escopo:
- `apps/web/src/app/`
- `apps/web/src/components/`
- `apps/web/src/lib/`
- `apps/web/package.json`
- `apps/web/next.config.ts`
- `apps/web/tsconfig.json`
- `apps/web/next-env.d.ts`
- `.gitignore`
- `packages/api-client/src/`
- `pnpm-lock.yaml`
## Depende de: [ ] `01-studio-core.md`
## O que criar:
- Layout de navegação (campanhas, conteúdos, assets, thumbnails, vídeos).
- Listas e formulários de marca/produto/campanha/conteúdo consumindo a API.
## Critério de conclusão:
- [ ] navegação e CRUD básico no browser
- [ ] estados de loading/erro
## Ao terminar: rodar `pnpm harness finish 02-web-shell.md --handoff "<resumo>"`
## Complexidade: média

## Baseline (git)
- apps/web/next.config.ts
- apps/web/package.json
- packages/api-client/src/index.ts
