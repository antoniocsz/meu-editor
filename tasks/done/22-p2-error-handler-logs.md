# Task: P2 — Error handler correto e logs com redaction
## Agente: `backend`
## Módulo: `studio`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: fix
## Escopo:
- `apps/api/src/server.ts`
- `apps/api/src/server.spec.ts`
- `tests/e2e/studio-flow.ts`
## Depende de: [x] 21-p1-timeline-ux-nielsen.md
## O que criar:
- Respeitar `err.statusCode` 4xx (413/415 do multipart deixam de virar 500) e logar 5xx com stack.
- Ativar logger Pino (fora de teste) com `reqId` e redaction de `authorization`/`cookie`.
## Critério de conclusão:
- [ ] 4xx conhecido mantém o status original
- [ ] 5xx desconhecido retorna 500 sem vazar stack e gera log
- [ ] testes verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 22 --handoff "<resumo>"`

## Baseline (git)
- tasks/queue/22-p2-error-handler-logs.md
- tasks/queue/23-p2-migracoes.md
- tasks/queue/24-p2-supply-chain.md
- tasks/queue/25-p2-paginacao.md
- tasks/queue/26-p2-contratos-unicos.md
