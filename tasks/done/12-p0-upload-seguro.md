# Task: P0 — Upload seguro (MIME/headers)
## Agente: `backend`
## Módulo: `packages/modules/assets`
## Feature: studio-mvp
## Prioridade: P0
## Tipo: fix
## Escopo:
- `apps/api/src/modules/assets/routes.ts`
- `apps/api/src/storage/assets.ts`
- `apps/api/src/server.ts`
- `apps/api/package.json`
- `apps/api/src/modules/assets/routes.spec.ts`
## Depende de: [ ] 11-p0-runner-seguro.md
## O que criar:
- Detecção real de MIME (file-type), allowlist (sem HTML/SVG de upload), nosniff/CSP/Content-Disposition.
## Critério de conclusão:
- [ ] HTML/fake PNG rejeitados; PNG real aceito
- [ ] headers de segurança no download
