# Task: P1 — UX da timeline/conteúdo com heurísticas de Nielsen
## Agente: `frontend`
## Módulo: `video`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: fix
## Escopo:
- `apps/web/src/app/contents/[id]/page.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/app/assets/page.tsx`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/contents/[id]/agent-panel.tsx`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/src/components/canvas/thumbnail-canvas.tsx`
- `apps/web/src/lib/api.ts`
- `packages/api-client/src/index.ts`
## Depende de: [ ] 20-p1-tema-shell-shadcn.md
## O que criar:
- Salvar antes de renderizar + indicador de alterações não salvas (prevenção de erro/visibilidade de estado).
- Polling de render com erro visível e intervalo estável; botão de render com estado "renderizando".
- Inputs numéricos tolerantes a decimais/vazio; labels associados e `aria-label` em botões de ícone; canvas com `role="img"`.
- Preview com aspect ratio correto, volume aplicado e áudio sincronizado; assets com `accept`, lazy e empty state.
- `api-client` com `put`/`upload`, timeout e mensagem de erro limpa.
## Critério de conclusão:
- [ ] editar e clicar em renderizar nunca renderiza estado antigo
- [ ] todo botão de ícone tem nome acessível; labels ligados aos campos
- [ ] erro/loading/empty visíveis e acionáveis em todas as telas tocadas
- [ ] preview respeita formato e volume
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 21 --handoff "<resumo>"`
