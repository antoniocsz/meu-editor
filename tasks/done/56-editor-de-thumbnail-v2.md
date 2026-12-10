# Task: editor de thumbnail v2
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/components/segmented.tsx`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
## Depende de: [x] `55-design-system-v2-e-nova-home.md`
## Contexto para ler: context/modules/studio/context.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Página de thumbnail com canvas fixo à esquerda e abas Texto/Fundo/Gerar com IA (task 54).
- Prancheta "Editor de thumbnail" no canvas de design (artifact JzeYXaGnES6KJSeB5VVR9d).
## O que criar:
- Alterações não salvas (achado 2 da revisão): selo "Alterações não salvas", Ctrl+S salva a variação, aviso ao sair da página (beforeunload, inclusive no app desktop).
- Painel Texto: família escolhida por amostras renderizadas na própria fonte; alinhamento, posição e peso em botões segmentados.
- Variações salvas em faixa de miniaturas (render do config no canvas), com a variação carregada marcada.
## Especificação:
- Sem mudança de rotas, contratos ou API.
- Opções em botões usam `aria-pressed`/radiogroup acessível; cor não é o único sinal.
## Critério de conclusão:
- [x] Editar marca "não salvo"; salvar ou carregar limpa a marca
- [x] Ctrl+S salva a variação
- [x] Amostras de fonte e botões segmentados funcionam e refletem no canvas
- [x] Faixa de variações mostra miniaturas e carrega ao clicar
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 56-editor-de-thumbnail-v2.md`
## Complexidade: média

## Baseline (git)
- apps/web/next.config.ts
- apps/web/src/app/agentes/page.tsx
- apps/web/src/app/assets/page.tsx
- apps/web/src/app/contents/[id]/agent-panel.tsx
- apps/web/src/app/contents/[id]/thumbnails/page.tsx
- apps/web/src/app/contents/[id]/videos/page.tsx
- apps/web/src/app/globals.css
- apps/web/src/app/layout.tsx
- apps/web/src/app/page.tsx
- apps/web/src/components/app-shell.tsx
- apps/web/src/components/edition-header.tsx
- apps/web/src/components/timeline/preview-player.tsx
- apps/web/src/components/ui/button.tsx
- apps/web/src/components/ui/input.tsx
- apps/web/src/components/ui/select.tsx
- apps/web/src/components/ui/tabs.tsx
- apps/web/src/components/ui/textarea.tsx
- context/features/app-desktop/ux-review.md
- context/modules/studio/status.md
- tasks/active/54-layout-de-editor-nas-etapas-da-edicao.md
- apps/web/src/components/status-badge.tsx
- tasks/done/54-layout-de-editor-nas-etapas-da-edicao.md
- tasks/done/55-design-system-v2-e-nova-home.md
- tasks/queue/56-editor-de-thumbnail-v2.md
