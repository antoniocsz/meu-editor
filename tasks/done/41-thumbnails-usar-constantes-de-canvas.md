# Task: thumbnails: usar constantes de canvas
## Agente: `frontend`
## Módulo: `assets`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: refactor
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
## Depende de: [x] `26-p2-contratos-unicos.md`
## Contexto para ler: context/modules/assets/context.md
## Skills a carregar: codegen.md + frontend.md
## O que já existe:
- `packages/contracts/src/thumbnails.ts` exporta `THUMBNAIL_WIDTH = 1280` e `THUMBNAIL_HEIGHT = 720` (task 26).
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx` ainda usa os literais em dois pontos: no payload `{ width: 1280, height: 720 }` de `generateArt` (~linha 133) e no texto do header "Editor 1280×720" (~linha 171).

## O que criar:
- Importar `THUMBNAIL_WIDTH`/`THUMBNAIL_HEIGHT` de `@saas/contracts` e usar no payload e no texto do header (`` `Editor ${THUMBNAIL_WIDTH}×${THUMBNAIL_HEIGHT}` ``).

## Especificação:
- Mudança de comportamento zero: payload idêntico, texto renderizado idêntico ("Editor 1280×720").
- Não tocar em mais nada da página (canvas, configuração, variações, form de arte).
- Não alterar `packages/contracts`.

## Critério de conclusão:
- [ ] Nenhum `1280`/`720` literal no arquivo
- [ ] Payload e texto do header derivados das constantes
- [ ] Typecheck + lint passando
## Ao terminar: rodar `pnpm harness finish 41-thumbnails-usar-constantes-de-canvas.md`
## Complexidade: baixa

## Baseline (git)
- tasks/queue/26-p2-contratos-unicos.md
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/26-p2-contratos-unicos.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/done/37-responsivo-do-formulario-gerar-arte.md
- tasks/done/38-sidebar-com-navegacao-do-sistema.md
- tasks/done/39-harness-escopo-e-worktree-em-lotes-paralelos.md
- tasks/done/40-configuracao-do-provider-openai-por-env.md
- tasks/queue/41-thumbnails-usar-constantes-de-canvas.md
