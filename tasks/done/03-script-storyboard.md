# Task: Roteiro e storyboard
## Agente: `fullstack`
## Módulo: `packages/modules/writing`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## ACs: AC-2
## Escopo:
- `apps/api/src/modules/writing/`
- `apps/api/src/storage/`
- `apps/api/src/server.ts`
- `apps/web/src/app/(studio)/contents/`
- `apps/web/src/app/contents/`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/globals.css`
- `apps/web/src/components/ui/`
- `apps/web/src/lib/`
- `apps/web/components.json`
- `apps/web/postcss.config.mjs`
- `apps/web/package.json`
- `apps/web/tsconfig.json`
- `packages/contracts/src/writing.ts`
- `packages/contracts/src/index.ts`
- `pnpm-lock.yaml`
## Depende de: [ ] `01-studio-core.md`, `02-web-shell.md`
## O que criar:
- Roteiro com versões (hook/corpo/CTA) e storyboard com cenas ordenáveis.
- Editor no web e persistência.
## Critério de conclusão:
- [ ] versões de roteiro e cenas persistidas
- [ ] testes/typecheck verdes
## Ao terminar: rodar `pnpm harness finish 03-script-storyboard.md --handoff "<resumo>"`
## Complexidade: média

## Baseline (git)
- apps/web/package.json
- pnpm-lock.yaml
- scripts/harness/src/lib/pipeline.js
- scripts/harness/templates/project/_base/.gitignore
- scripts/harness/tests/dor.test.js
- apps/web/postcss.config.mjs
