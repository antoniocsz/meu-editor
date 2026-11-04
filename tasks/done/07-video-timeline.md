# Task: Timeline de vídeo (MVP)
## Agente: `frontend`
## Módulo: `packages/modules/video`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## ACs: AC-6
## Escopo:
- `apps/api/src/modules/video/`
- `apps/api/src/storage/`
- `apps/api/src/server.ts`
- `packages/contracts/src/video.ts`
- `packages/contracts/src/index.ts`
- `apps/web/src/app/contents/[id]/videos/`
- `apps/web/src/components/timeline/`
- `apps/web/src/app/contents/[id]/page.tsx`
## Depende de: [ ] `04-assets-library.md`
## O que criar:
- Timeline simples: trim, concatenação de cenas, legendas, áudio e overlays (sem multi-trilha).
- Preview leve no browser.
## Critério de conclusão:
- [ ] montar timeline e reproduzir preview
- [ ] persistir o projeto de vídeo
## Ao terminar: rodar `pnpm harness finish 07-video-timeline.md --handoff "<resumo>"`
## Complexidade: alta

## Baseline (git)
- apps/api/src/storage/db.ts
- packages/contracts/src/index.ts
- packages/contracts/src/video.ts
