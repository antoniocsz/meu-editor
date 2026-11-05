# Task: P2 — Migrações versionadas
## Agente: `backend`
## Módulo: `studio`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## Escopo:
- `apps/api/src/storage/db.ts`
- `apps/api/src/storage/migrations.spec.ts`
## Depende de: [ ] 22-p2-error-handler-logs.md
## O que criar:
- Tabela `schema_migrations` e lista numerada de migrações aplicadas em transação.
- Migração 1 = schema atual (idempotente para bancos existentes); falha faz rollback e não registra versão.
- Teste de idempotência e de versão aplicada.
## Critério de conclusão:
- [ ] banco novo e banco existente convergem para a mesma versão
- [ ] rodar `openDb` duas vezes não reaplica migração
- [ ] teste verde
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 23 --handoff "<resumo>"`
