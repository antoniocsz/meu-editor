# Plano: thumb-editor-rico

> Decisões técnicas da feature (derivado da spec). Criado em 2026-11-13.

## Abordagem

Duas metades independentes tecnicamente, mas a UI compartilha o mesmo arquivo de página — então a ordem é
backend → tipografia → iteração.

1. **Backend primeiro** (contratos + rotas), porque a UI depende dos novos campos e endpoints.
2. **Tipografia no canvas** antes da iteração: o canvas é o que o usuário vê enquanto ajusta o texto, e os novos
   campos entram no `ThumbnailConfig` que a página já persiste.
3. **Iteração do prompt por último**, já com a UI estável.

### Prompt

- `POST /api/contents/:id/thumbnails/art/prompt` — entrada `{ idea?, prompt?, feedback?, model? }`:
  - sem `prompt`/`feedback`: gera do zero a partir do briefing (comportamento atual do agente);
  - com `feedback` + `prompt`: pede ao agente que revise o prompt dado aplicando o feedback, mantendo o resto;
  - devolve `{ prompt, runId }` e grava `AgentRun` (auditoria), sem chamar provider.
- `POST /art` ganha `prompt?: string`: quando presente, ignora o agente e usa o texto direto (custo = só imagem).
- O fluxo one-shot atual continua funcionando (`idea` sem `prompt`).

### Tipografia

- Campos compartilhados entre título e subtítulo (o escopo "completo" do usuário não inclui estilo independente por campo):
  `fontFamily`, `fontWeight`, `uppercase`, `align`, `verticalAlign`, `lineHeight`, `shadow`, `stroke`.
- `fontFamily`: `sans | serif | mono | bebas | anton | archivo`. Display via `next/font/google` (já usado com Geist),
  sem dependência nova. O canvas resolve a família pela CSS variable (`getComputedStyle(document.documentElement)`).
- Antes de desenhar: `await document.fonts.ready` e `document.fonts.load()` da família/peso usados, para o PNG não sair
  com fonte de fallback.
- O export continua `canvas.toBlob()` — como o desenho já usa a fonte carregada, o PNG acompanha.

## Módulos e arquivos afetados

- `packages/contracts/src/thumbnails.ts` — tipos de tipografia + entrada/saída do prompt.
- `apps/api/src/modules/assets/thumbnails-art.ts` — `buildPrompt` (modo from-scratch vs refine) e `generateThumbnailArt` com `prompt`.
- `apps/api/src/modules/assets/thumbnails.routes.ts` — rota nova `/art/prompt`.
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx` — editor de prompt, controles de tipografia, fontes.
- `apps/web/src/components/canvas/thumbnail-canvas.tsx` — desenho com os novos campos.
- `context/modules/assets/` — status/handoff.

## Ordem de tasks

1. `48-thumb-prompt-iteravel` (backend: contratos + rota de prompt + `prompt` no art) — depende de: —
2. `49-thumb-tipografia` (frontend: contratos + canvas + controles) — depende de: 48
3. `50-thumb-iteracao-ui` (frontend: editor/refinar/gerar com prompt) — depende de: 48, 49

## Riscos

- **Fonte não carregada no canvas** → PNG com fallback. Mitigar com `document.fonts.load` antes do `drawImage`/`fillText`
  e redesenhar quando `fonts.ready` resolver.
- **Config antiga sem os campos novos** → canvas deve aplicar defaults (`sans`, `700`, `left`, `bottom`, etc.) para não
  desenhar `undefined`.
- **Custo duplicado**: refinar e depois gerar são duas chamadas; deixar explícito na UI que "Refinar" não gera imagem.
- **Prompt grande**: `MAX_PROMPT_CHARS` (8000) já limita; o textarea precisa do mesmo teto para não estourar no submit.
