# Task: P2 — Contratos TypeScript + schema com fonte única
## Agente: `backend`
## Módulo: `video`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: refactor
## Escopo:
- `packages/contracts/package.json`
- `packages/contracts/src/video.ts`
- `packages/contracts/src/assets.ts`
- `packages/contracts/src/thumbnails.ts`
- `apps/api/src/modules/video/routes.ts`
- `apps/api/src/modules/assets/thumbnails.routes.ts`
- `apps/api/src/modules/assets/routes.ts`
## Depende de: [ ] 25-p2-paginacao.md
## O que criar:
- Fonte única (TypeBox/Zod) para os corpos de video, assets e thumbnails, derivando tipo TS + JSON Schema usado pelo Fastify.
- Remover divergências atuais (ex.: `volume` obrigatório no TS e opcional no schema; dimensões fixas do canvas).
## Critério de conclusão:
- [ ] schema e tipo saem do mesmo módulo
- [ ] payloads que passam no runtime respeitam o tipo
- [ ] testes de contrato verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 26 --handoff "<resumo>"`
