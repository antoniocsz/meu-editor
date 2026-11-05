# Task: P0 — Runner OpenCode seguro
## Agente: `backend`
## Módulo: `packages/modules/orchestration`
## Feature: studio-mvp
## Prioridade: P0
## Tipo: fix
## Escopo:
- `apps/api/src/modules/orchestration/runner.ts`
- `apps/api/src/modules/orchestration/routes.spec.ts`
- `.opencode/agent/content-writer.md`
## Depende de: [x] 10-e2e-studio.md
## O que criar:
- Spawn sem shell (exe do @opencode/cli no Windows), prompt como argv único e limite 8KB.
- Env allowlist sem chaves de provider; agente dedicado com bash/edit/webfetch negados.
## Critério de conclusão:
- [ ] runner não usa shell e não herda segredos
- [ ] agente restrito usado por padrão
- [ ] testes verdes
## Ao terminar: rodar `pnpm harness finish 11-p0-runner-seguro.md --handoff "<resumo>"`

## Baseline (git)
- tasks/queue/11-p0-runner-seguro.md
- tasks/queue/12-p0-upload-seguro.md
- tasks/queue/13-p0-origin-guard.md
- tasks/queue/14-p0-exclusao-segura.md
