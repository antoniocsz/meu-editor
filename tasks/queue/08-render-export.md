# Task: Render FFmpeg + export
## Agente: `backend`
## Módulo: `packages/modules/video`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## ACs: AC-7
## Escopo:
- `apps/api/src/modules/render/`
- `apps/api/src/jobs/`
- `packages/contracts/src/render.ts`
- `apps/api/package.json`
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
