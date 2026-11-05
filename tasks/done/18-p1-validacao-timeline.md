# Task: P1 — Validação de timeline no PUT
## Agente: `backend`
## Módulo: `video`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: fix
## Escopo:
- `apps/api/src/modules/video/routes.ts`
- `apps/api/src/modules/video/repository.ts`
- `apps/api/src/modules/video/routes.spec.ts`
- `apps/api/src/modules/render/routes.spec.ts`
- `apps/api/src/modules/render/renderer.ts`
- `tests/e2e/studio-flow.ts`
## Depende de: [ ] 17-p1-asset-metadados.md
## O que criar:
- Rejeitar com 400: `trimEnd <= trimStart`, ids duplicados, `caption/overlay end <= start`, asset inexistente ou de kind incompatível, `audioAssetId` que não é áudio.
- Validar no PUT e novamente no render (defesa em profundidade), com mensagem por campo.
## Critério de conclusão:
- [ ] timeline inválida retorna 400 com detalhe
- [ ] timeline válida continua salvando e renderizando
- [ ] testes cobrindo cada regra
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 18 --handoff "<resumo>"`
