# Task: P2 — Tooltips de ajuda nos formulários
## Agente: `frontend`
## Módulo: `studio`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## Escopo:
- `apps/web/src/components/ui/tooltip.tsx`
- `apps/web/src/components/field-hint.tsx`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/contents/[id]/page.tsx`
- `apps/web/src/app/contents/[id]/agent-panel.tsx`
- `apps/web/src/app/assets/page.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
## Depende de: [ ] 27-p2-onboarding-fluxo.md
## O que criar:
- Tooltip acessível (Base UI) com gatilho de teclado e `FieldLabel`/`FieldHint` reutilizáveis.
- Explicar os campos de todos os formulários: dependências (marca/produto/campanha), formatos, trim/volume, legenda/overlay, asset e thumbnail.
## Critério de conclusão:
- [ ] todo campo não óbvio tem ajuda contextual
- [ ] tooltip abre por hover e por foco, sem quebrar layout
- [ ] labels continuam associados aos inputs
- [ ] build/typecheck/lint verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 28 --handoff "<resumo>"`
