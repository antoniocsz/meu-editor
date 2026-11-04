# Task: Render FFmpeg + export
## Agente: `backend`
## Módulo: `packages/modules/video`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## ACs: AC-7
## Escopo:
- `apps/api/src/modules/render/`
- `apps/api/src/storage/`
- `apps/api/src/server.ts`
- `apps/api/src/types/`
- `apps/api/package.json`
- `packages/contracts/src/render.ts`
- `packages/contracts/src/index.ts`
- `apps/web/src/app/contents/[id]/videos/`
- `package.json`
- `pnpm-workspace.yaml`
- `pnpm-lock.yaml`
## Depende de: [ ] `07-video-timeline.md`
## O que criar:
- Job de render com FFmpeg nos formatos 9:16, 16:9 e 1:1.
- Pacote de export: arquivo final + legenda/hashtags/metadados por plataforma.
- Progresso/erros do job na API.
## Critério de conclusão:
- [ ] render real de um projeto de exemplo
- [ ] três formatos e pacote de metadados
## Ao terminar: rodar `pnpm harness finish 08-render-export.md --handoff "<resumo>"`
## Complexidade: alta

## Baseline (git)
- apps/api/package.json
- apps/api/src/server.ts
- apps/api/src/storage/db.ts
- apps/web/src/app/contents/[id]/videos/page.tsx
- package.json
- packages/contracts/src/index.ts
- pnpm-lock.yaml
- pnpm-workspace.yaml
- apps/api/src/modules/render/renderer.ts
- apps/api/src/modules/render/repository.ts
- apps/api/src/modules/render/routes.spec.ts
- apps/api/src/modules/render/routes.ts
- apps/api/src/types/ffmpeg-static.d.ts
- packages/contracts/src/render.ts
