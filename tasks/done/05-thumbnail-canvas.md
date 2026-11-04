# Task: Thumbnail com canvas
## Agente: `frontend`
## Módulo: `packages/modules/assets`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## ACs: AC-4
## Escopo:
- `apps/api/src/modules/assets/`
- `apps/api/src/storage/`
- `apps/api/src/server.ts`
- `packages/contracts/src/thumbnails.ts`
- `packages/contracts/src/index.ts`
- `apps/web/src/app/contents/[id]/`
- `apps/web/src/components/canvas/`
## Depende de: [ ] `04-assets-library.md`
## O que criar:
- Canvas de edição (texto, imagem de fundo, overlays) e export PNG.
- Salvar variações de thumbnail ligadas ao conteúdo.
## Critério de conclusão:
- [ ] editar, salvar e exportar thumbnail
- [ ] variações listadas no conteúdo
## Ao terminar: rodar `pnpm harness finish 05-thumbnail-canvas.md --handoff "<resumo>"`
## Complexidade: média

## Baseline (git)
- apps/api/src/storage/db.ts
- packages/contracts/src/index.ts
- packages/contracts/src/thumbnails.ts
