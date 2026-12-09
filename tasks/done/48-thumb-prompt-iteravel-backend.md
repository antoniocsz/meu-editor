# Task: thumb: prompt iteravel (backend)
## Agente: `backend`
## Módulo: `assets`
## Feature: thumb-editor-rico
## ACs: AC-1, AC-2, AC-3
## Prioridade: P1
## Tipo: feat
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/thumbnails.ts`
- `apps/api/src/modules/assets/thumbnails-art.ts`
- `apps/api/src/modules/assets/thumbnails.routes.ts`
- `apps/api/src/modules/assets/thumbnails-art.spec.ts`
- `apps/api/src/modules/assets/thumbnails.routes.spec.ts`
## Depende de: [x] `47-harness-gate-secrets-e-template-do-api-client.md`
## Contexto para ler: context/features/thumb-editor-rico/{spec,plan}.md + context/modules/assets/context.md
## Skills a carregar: codegen.md + backend.md + testing.md
## O que já existe:
- `thumbnails-art.ts` — `buildArtDirectorRequest` monta o pedido (briefing literal + contexto secundário + regra de não inventar), chama `runAgent` (async), grava `AgentRun`, extrai o `PROMPT:` e chama `generateImage`.
- `ThumbnailArtInput` = `{ idea?, provider, model?, width?, height? }`; `ThumbnailArtResult` = `{ status, provider, assetId?, prompt?, costUsd?, runId?, message? }`.
- Rotas em `thumbnails.routes.ts`: `/art` devolve 201/501/502 conforme o status.
- `thumbnails-art.spec.ts` cobre o pedido montado e os formatos de saída; `thumbnails.routes.spec.ts` cobre os status.

## O que criar:
1. **Contratos**
   - `ThumbnailPromptInput` = `{ idea?, prompt?, feedback?, model? }`.
   - `ThumbnailPromptResult` = `{ prompt: string; runId: string }` (erro → `{ message }`? manter simples: lançar/retornar status).
   - `ThumbnailArtInput` ganha `prompt?: string` (quando presente, pula o agente).
2. **`thumbnails-art.ts`**
   - `buildPromptRequest(input)` decide o modo:
     - **from scratch**: só `idea` (comportamento atual);
     - **refine**: `prompt` + `feedback` → pedido que manda revisar o prompt dado aplicando o feedback, preservando os elementos que o feedback não pede para mudar.
   - `generateArtPrompt(db, contentId, input)` → roda o agente, grava `AgentRun`, devolve `{ prompt, runId }`. **Sem provider, sem custo de imagem.**
   - `generateThumbnailArt` usa `input.prompt` quando presente (sem agente) e mantém o caminho atual quando ausente.
3. **Rota**
   - `POST /api/contents/:contentId/thumbnails/art/prompt` com `ThumbnailPromptInputSchema` (todos opcionais, `additionalProperties: false`, `maxLength` coerente com `MAX_PROMPT_CHARS`).
   - Resposta 200 com `{ prompt, runId }`; agente com erro → 502 com `{ error }` legível.
4. **Testes**
   - from scratch devolve prompt e grava run;
   - refine envia o prompt anterior + feedback no pedido e devolve revisado;
   - `/art` com `prompt` explícito **não** chama o runner e **não** cria `AgentRun` (prova com spy/contagem);
   - schema rejeita `prompt` acima do teto.

## Especificação:
- Não mudar o formato CONCEITO/PROMPT/TEXTO nem `extractVisualPrompt`.
- O refine precisa mencionar que o prompt anterior é a base e que só o pedido no feedback deve mudar.
- `idea` vazio + `prompt` presente + `feedback` vazio → erro 400 ("informe feedback para refinar").
- Nenhuma dependência nova; nenhum provider novo.
- `ThumbnailArtInput.provider` continua obrigatório no `/art`; o endpoint de prompt não tem provider.

## Critério de conclusão:
- [ ] `/art/prompt` gera prompt sem tocar em provider nem em `assets`
- [ ] `/art` com `prompt` explícito não chama o agente (sem novo `AgentRun`)
- [ ] Refine devolve prompt revisado a partir do anterior + feedback
- [ ] Testes, typecheck e lint passando
## Ao terminar: `pnpm harness finish 48-thumb-prompt-iteravel-backend.md`
## Complexidade: média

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
- tasks/queue/48-thumb-prompt-iteravel-backend.md
