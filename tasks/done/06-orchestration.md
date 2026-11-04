# Task: Orquestração OpenCode + skills
## Agente: `backend`
## Módulo: `packages/modules/orchestration`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## ACs: AC-5
## Escopo:
- `apps/api/src/modules/orchestration/`
- `apps/api/src/storage/`
- `apps/api/src/server.ts`
- `.opencode/skill/`
- `packages/contracts/src/agents.ts`
- `packages/contracts/src/index.ts`
- `apps/web/src/app/contents/[id]/`
## Depende de: [ ] `01-studio-core.md`
## O que criar:
- Integração com OpenCode (SDK/server) para iniciar sessões de skills.
- Skills: roteirista, diretor de arte, estrategista social.
- Modelos configuráveis (`opencode-go/glm-5.3-flash`, `opencode-go/mimo-v2.6-flash`) e registro de AgentRun.
## Critério de conclusão:
- [ ] executar skill e persistir saída estruturada
- [ ] modelo configurável por papel
## Ao terminar: rodar `pnpm harness finish 06-orchestration.md --handoff "<resumo>"`
## Complexidade: alta

## Baseline (git)
- apps/api/src/server.ts
- apps/api/src/storage/db.ts
- apps/web/src/app/contents/[id]/page.tsx
- packages/contracts/src/index.ts
- .opencode/skill/art-director/SKILL.md
- .opencode/skill/scriptwriter/SKILL.md
- .opencode/skill/social-strategist/SKILL.md
- apps/api/src/modules/orchestration/repository.ts
- apps/api/src/modules/orchestration/routes.spec.ts
- apps/api/src/modules/orchestration/routes.ts
- apps/api/src/modules/orchestration/runner.ts
- apps/web/src/app/contents/[id]/agent-panel.tsx
- packages/contracts/src/agents.ts
