# Task: Orquestração OpenCode + skills
## Agente: `backend`
## Módulo: `packages/modules/orchestration`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## ACs: AC-5
## Escopo:
- `apps/api/src/modules/orchestration/`
- `.opencode/skill/`
- `packages/contracts/src/agents.ts`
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
