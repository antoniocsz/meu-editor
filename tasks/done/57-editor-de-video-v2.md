# Task: editor de video v2
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/src/components/timeline/timeline-tracks.tsx`
- `apps/web/src/lib/use-unsaved-changes.ts`
- `apps/api/src/modules/assets/routes.ts`
- `apps/api/src/modules/assets/routes.spec.ts`
- `apps/api/src/storage/assets.ts`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
## Depende de: [x] `56-editor-de-thumbnail-v2.md`
## Contexto para ler: context/modules/studio/context.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Página de vídeo com preview fixo e cartões Clipes/Legendas/Overlays/Áudio/Exportar (task 54).
- Prancheta "Editor de vídeo" no canvas de design (artifact JzeYXaGnES6KJSeB5VVR9d).
## O que criar:
- Linha do tempo com régua e faixas Vídeo, Legendas, Destaques e Áudio; cursor de reprodução; clique na régua/faixa leva o player ao tempo.
- Inspetor do item selecionado (clipe, legenda, destaque, áudio), com "usar tempo atual do player como início" e remover.
- "+ Clipe", "+ Legenda" e "+ Destaque" criam o item no tempo atual e já o selecionam.
- Player: busca por tempo, tempos em mm:ss.d, atalhos Espaço / J K L.
- Renderizar no cabeçalho (formato + botão); renders listados abaixo da linha do tempo.
- API: `/api/assets/:id/file` responde a Range (206), para o player conseguir buscar no vídeo.
- Hook comum de alterações não salvas (Ctrl+S, aviso ao sair) usado por vídeo e thumbnail.
## Especificação:
- Sem mudança de rotas ou contratos (a API só passa a aceitar Range). "Overlay" passa a se chamar "Destaque" na interface.
## Critério de conclusão:
- [x] Faixas mostram clipes, legendas, destaques e áudio proporcionais ao tempo
- [x] Selecionar um bloco abre o inspetor; editar reflete na faixa e no preview
- [x] Clique na régua move o cursor e o player
- [x] Ctrl+S salva a timeline; sair com alterações pede confirmação
- [x] Sem scroll horizontal em 375px
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 57-editor-de-video-v2.md`
## Complexidade: média

## Baseline (git)
- tasks/queue/57-editor-de-video-v2.md
