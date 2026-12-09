# Task: thumb: controles de tipografia e prompt editavel na UI
## Agente: `frontend`
## Módulo: `assets`
## Feature: thumb-editor-rico
## ACs: AC-4, AC-5
## Prioridade: P1
## Tipo: feat
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
## Depende de: [x] `49-thumb-tipografia-no-canvas-e-fontes.md`
## Contexto para ler: context/features/thumb-editor-rico/{spec,plan}.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Página do editor: card "Gerar arte com agente" (ideia + provider + modelo + botão) e, abaixo, `ThumbnailCanvas` + card "Configuração" (nome, imagem de fundo, cor, título, subtítulo, tamanhos, overlay) + lista de variações.
- O prompt gerado aparece só num `<details>` somente-leitura.
- A task 48 criou `POST /contents/:id/thumbnails/art/prompt` (`{ idea?, prompt?, feedback?, model? }` → `{ prompt, runId }`) e `prompt` opcional no `/art`.
- A task 49 criou `fontFamily`, `fontWeight`, `uppercase`, `align`, `verticalAlign`, `lineHeight`, `shadow`, `stroke` no `ThumbnailConfig`, além de `THUMBNAIL_FONT_FAMILIES`/defaults.
- Existem `Field`/`FieldAction` em `components/ui/field.tsx` e `FieldLabel` em `components/field-hint.tsx`.

## O que criar:
1. **Prompt editável**
   - Substituir o `<details>` por um card/bloco sempre visível: `Textarea` com o prompt (máx. `THUMBNAIL_PROMPT_MAX_CHARS`), contador de caracteres quando passar de 80% do teto, e ações:
     - **Gerar imagem com este prompt** → `POST /art` com `{ provider, model, width: THUMBNAIL_WIDTH, height: THUMBNAIL_HEIGHT, prompt }` (sem agente; a resposta já aplica o fundo, grava custo e nomeia o asset).
     - **Refinar** → abre/usa um campo de feedback curto e chama `/art/prompt` com `{ prompt, feedback, model }`, substituindo o texto do textarea pela revisão. Deixar explícito no texto: "Refinar não gera imagem".
   - O botão "Gerar arte" (one-shot com ideia) continua; ao voltar prompt, ele preenche o textarea.
   - Estados: desabilitar ações sem prompt, `aria-busy`/spinner durante as chamadas, erro em `role="alert"`.
2. **Tipografia no card "Configuração"**
   - Controles: família (`THUMBNAIL_FONT_FAMILIES`, com rótulos legíveis), peso (400/600/700/900), caixa alta, alinhamento (esquerda/centro), posição vertical (topo/meio/base), entrelinha (número, passo 0.05), sombra (checkbox), contorno (largura + cor).
   - Reusar `Field`/`Select`/`Input` existentes; sem componente novo se der para compor com o que há.
   - Aplicar direto em `config` (`setConfig`), refletindo no canvas imediatamente.

## Especificação:
- Timeout das chamadas longas: usar `{ timeoutMs: 360_000 }` (padrão já adotado nas gerações).
- Não alterar o provider/modelo já escolhidos ao refinar.
- Custo: `/art` devolve `costUsd`; mostrar na mensagem de sucesso (padrão da task 43).
- Não tocar em `thumbnail-canvas.tsx`, `layout.tsx` nem nos contratos.
- Estados de loading e erro não podem sumir com a tela; manter skeleton e `role="alert"` existentes.
- Mobile: controles empilham; o textarea do prompt não pode causar scroll horizontal em 375px.

## Critério de conclusão:
- [ ] Prompt aparece em textarea editável e é enviado no `/art` sem chamar o agente
- [ ] "Refinar" devolve prompt revisado e deixa claro que não gerou imagem
- [ ] Todos os controles de tipografia alteram o canvas na hora
- [ ] Variação salva carrega os novos campos ao reabrir
- [ ] Typecheck + lint + build passando
## Ao terminar: `pnpm harness finish 50-thumb-controles-de-tipografia-e-prompt-editavel-.md`
## Complexidade: alta

## Baseline (git)
- tasks/queue/26-p2-contratos-unicos.md
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- context/features/thumb-editor-rico/plan.md
- context/features/thumb-editor-rico/spec.md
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
- tasks/queue/50-thumb-controles-de-tipografia-e-prompt-editavel-.md
