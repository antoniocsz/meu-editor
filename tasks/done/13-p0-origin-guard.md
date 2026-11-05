# Task: P0 — Guard de Origin/Host e CSRF
## Agente: `backend`
## Módulo: `packages/modules/studio`
## Feature: studio-mvp
## Prioridade: P0
## Tipo: fix
## Escopo:
- `apps/api/src/server.ts`
- `apps/api/src/server.spec.ts`
## Depende de: [ ] 12-p0-upload-seguro.md
## O que criar:
- Em mutações, exigir Host local e Origin permitido (localhost/127.0.0.1:3001) ou ausente; 403 caso contrário.
## Critério de conclusão:
- [ ] POST com Origin externo retorna 403
- [ ] Origin do web e sem Origin passam
