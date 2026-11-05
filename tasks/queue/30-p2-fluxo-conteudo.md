# Task: P2 — Fluxo visível entre as telas do conteúdo
## Agente: `frontend`
## Módulo: `video`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## Escopo:
- `apps/web/src/components/content-flow.tsx`
- `apps/web/src/app/contents/[id]/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
## Depende de: [ ] 29-p2-home-guiada.md
## O que criar:
- Navegação de etapas do conteúdo (Roteiro e cenas → Thumbnail → Vídeo), com etapa atual destacada e links para todas.
- Mostrar a etapa no topo das três telas; no conteúdo, indicar contagem de roteiros/cenas e próximo passo.
- CTA “Continuar para thumbnail/vídeo” ao concluir uma etapa.
## Critério de conclusão:
- [ ] é possível ir e voltar entre as três telas sem usar “voltar”
- [ ] etapa atual visível e consistente
- [ ] build/typecheck/lint verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 30 --handoff "<resumo>"`
