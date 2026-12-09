# Task: layout de editor nas etapas da edicao
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/components/edition-header.tsx`
- `apps/web/src/components/content-flow.tsx`
- `apps/web/src/app/contents/[id]/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/next.config.ts`
- `context/features/app-desktop/ux-review.md`
- `context/modules/studio/status.md`
## Depende de: —
## Contexto para ler: context/modules/studio/context.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- `ContentFlow` (stepper Roteiro → Thumbnail → Vídeo) usado nas 3 páginas, cada uma com cabeçalho próprio.
- Revisão de UI/UX em `context/features/app-desktop/ux-review.md` (achados 1, 3, 4 e 17).
## O que criar:
- `components/edition-header.tsx` → breadcrumb "Edições › {título}", formato e status, stepper e slot de ações.
- Thumbnail: canvas fixo à esquerda com barra (nome, Salvar variação, Exportar PNG) e variações; painel à direita com abas Texto · Fundo · Gerar com IA.
- Vídeo: preview limitado a ~65vh e fixo ao lado das seções de edição em telas largas.
- Mesma largura (`max-w-7xl`) nas três etapas; `devIndicators: false` no Next.
## Especificação:
- Sem mudança de contratos, rotas ou comportamento de dados: só layout e textos de cabeçalho.
- Abas montadas sempre (`keepMounted`) para não perder estado de formulário.
- Sem scroll horizontal em 375px; abaixo de `lg` as colunas empilham (canvas primeiro).
## Critério de conclusão:
- [ ] Na thumbnail a 1440×900 o canvas fica visível enquanto se edita qualquer aba
- [ ] No vídeo a 1440×900 preview e controles de clipe aparecem na mesma tela
- [ ] As 3 etapas mostram o mesmo cabeçalho com o título da edição e link para Edições
- [ ] Typecheck passando
- [ ] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 54-layout-de-editor-nas-etapas-da-edicao.md`
## Complexidade: baixa

## Baseline (git)
- README.md
- context/project/runbook.md
- context/project/stack.md
- package.json
- pnpm-lock.yaml
- pnpm-workspace.yaml
- tasks/queue/26-p2-contratos-unicos.md
- apps/desktop/package.json
- apps/desktop/src/main.ts
- apps/desktop/src/services.ts
- apps/desktop/src/splash.ts
- apps/desktop/src/window-state.ts
- apps/desktop/tsconfig.json
- context/features/app-desktop/ux-review.md
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- context/features/thumb-editor-rico/plan.md
- context/features/thumb-editor-rico/spec.md
- context/features/thumb-referencia/plan.md
- context/features/thumb-referencia/spec.md
- context/project/adr/ADR-006-desktop-electron.md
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
- tasks/done/41-thumbnails-usar-constantes-de-canvas.md
- tasks/done/42-provider-openrouter-de-imagem.md
- tasks/done/43-asset-gerado-custo-e-nome-legivel.md
- tasks/done/44-art-timeouts-coerentes-e-agente-nao-bloqueante.md
- tasks/done/45-art-director-prompt-fiel-ao-briefing.md
- tasks/done/46-hotfix-agente-espera-stdin-eternamente.md
- tasks/done/47-harness-gate-secrets-e-template-do-api-client.md
- tasks/done/48-thumb-prompt-iteravel-backend.md
- tasks/done/49-thumb-tipografia-no-canvas-e-fontes.md
- tasks/done/50-thumb-controles-de-tipografia-e-prompt-editavel-.md
- tasks/done/51-thumb-imagem-de-referencia-backend.md
- tasks/done/52-thumb-ui-da-imagem-de-referencia.md
- tasks/done/53-app-desktop-electron.md
- tasks/queue/54-layout-de-editor-nas-etapas-da-edicao.md
