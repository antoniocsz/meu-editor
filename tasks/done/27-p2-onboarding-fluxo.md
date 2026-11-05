# Task: P2 — Onboarding do fluxo marca → produto → campanha → conteúdo
## Agente: `frontend`
## Módulo: `studio`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## Escopo:
- `apps/web/src/app/page.tsx`
- `apps/web/src/components/onboarding.tsx`
## Depende de: [x] 25-p2-paginacao.md
## O que criar:
- Guia de 4 etapas no topo do estúdio, com progresso, etapa atual destacada e link âncora para o card correspondente.
- Dismissível e persistido em `localStorage`; some quando as 4 etapas estão concluídas.
## Critério de conclusão:
- [ ] progresso reflete as contagens reais
- [ ] próxima etapa destacada e clicável
- [ ] dismiss persiste e não quebra hidratação
- [ ] build/typecheck verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 27 --handoff "<resumo>"`

## Baseline (git)
- tasks/queue/27-p2-onboarding-fluxo.md
- tasks/queue/28-p2-tooltips-forms.md
