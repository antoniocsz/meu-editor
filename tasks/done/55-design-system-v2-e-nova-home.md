# Task: design system v2 e nova home
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/globals.css`
- `apps/web/src/components/ui/button.tsx`
- `apps/web/src/components/ui/input.tsx`
- `apps/web/src/components/ui/select.tsx`
- `apps/web/src/components/ui/textarea.tsx`
- `apps/web/src/components/ui/tabs.tsx`
- `apps/web/src/components/ui/card.tsx`
- `apps/web/src/components/status-badge.tsx`
- `apps/web/src/components/app-shell.tsx`
- `apps/web/src/components/edition-header.tsx`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/agentes/page.tsx`
- `apps/web/src/app/assets/page.tsx`
- `apps/web/src/app/contents/[id]/agent-panel.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
## Depende de: [x] `54-layout-de-editor-nas-etapas-da-edicao.md`
## Contexto para ler: context/modules/studio/context.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Tema escuro em `globals.css` (oklch neutro + âmbar), componentes shadcn/base-ui em `components/ui`.
- Proposta aprovada: canvas "Meu Editor — proposta de design" (artifact JzeYXaGnES6KJSeB5VVR9d), pranchetas Fundamentos e Edições.
## O que criar:
- Tokens v2 em `globals.css`: superfícies #0E0E10/#17171A/#1F1F23/#2A2A30, texto #F2F2F3/#A1A1AA/#8B8B94, âmbar #F5B23D, sucesso/informação/erro; raio 8 (controles) e 14 (cartões).
- Controles com 36px (h-9) em botão, campo e select; abas `line` com sublinhado âmbar.
- `components/status-badge.tsx`: status com ponto colorido + texto (cor não é o único indicador).
- Navegação: "Biblioteca" (Assets), "Assistentes" (Agentes), marca "Meu Editor".
- Home: busca por título/campanha, filtro por status com contagem, formato em botões na criação, edições em cartões (formato/proporção, status, editada há X); status passa a ser alterado no cabeçalho da edição.
## Especificação:
- Sem mudança de rotas, contratos ou API.
- Nenhum hex fora de `globals.css`: componentes usam tokens.
## Critério de conclusão:
- [x] Home a 1440×900 mostra busca, filtros e cartões; filtro e busca funcionam
- [x] Status alterável no cabeçalho da edição
- [x] Sem scroll horizontal em 375px
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 55-design-system-v2-e-nova-home.md`
## Complexidade: baixa

## Baseline (git)
- apps/web/next.config.ts
- apps/web/src/app/contents/[id]/thumbnails/page.tsx
- apps/web/src/app/contents/[id]/videos/page.tsx
- apps/web/src/components/timeline/preview-player.tsx
- context/features/app-desktop/ux-review.md
- context/modules/studio/status.md
- tasks/active/54-layout-de-editor-nas-etapas-da-edicao.md
- tasks/done/54-layout-de-editor-nas-etapas-da-edicao.md
- tasks/queue/55-design-system-v2-e-nova-home.md
