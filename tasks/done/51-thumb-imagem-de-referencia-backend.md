# Task: thumb: imagem de referencia (backend)
## Agente: `backend`
## Módulo: `assets`
## Feature: thumb-referencia
## ACs: AC-2, AC-3, AC-4, AC-6
## Prioridade: P1
## Tipo: feat
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/thumbnails.ts`
- `packages/contracts/src/providers.ts`
- `apps/api/src/modules/orchestration/runner.ts`
- `apps/api/src/modules/orchestration/routes.spec.ts`
- `apps/api/src/modules/assets/thumbnails-art.ts`
- `apps/api/src/modules/assets/thumbnails-art.spec.ts`
- `apps/api/src/modules/providers/image-providers.ts`
- `apps/api/src/modules/providers/routes.spec.ts`
## Depende de: [x] `50-thumb-controles-de-tipografia-e-prompt-editavel-.md`
## Contexto para ler: context/features/thumb-referencia/{spec,plan}.md + context/modules/assets/context.md
## Skills a carregar: codegen.md + backend.md + testing.md
## O que já existe:
- `runAgent` (async, `spawn` com `stdio: ['ignore','pipe','pipe']`) — `opencode run --agent content-writer --model ... --format json <prompt>`; **`--file` não é usado**.
- `buildArtDirectorRequest`/`buildPromptRequest` em `thumbnails-art.ts`; `generateArtPrompt` e `generateThumbnailArt`.
- `ImageGenerateInput` = `{ provider, prompt, contentId?, width?, height?, name? }`; `openRouterImage` envia `{ model, prompt, aspect_ratio }` e lê `data[0]` + `usage.cost`.
- Storage: `getAsset`/`getAssetFile`/`assetFilePath` em `apps/api/src/modules/assets/repository.ts` e `storage/`; assets têm `mime`, `size`, `id`.
- `opencode run --help` confirma `--file, -f <string>` (anexo da mensagem).

## O que criar:
1. **Contratos**
   - `ThumbnailPromptInput` e `ThumbnailArtInput` ganham `referenceAssetId?: string | null`.
   - `ImageGenerateInput` ganha `referenceAssetIds?: string[]`.
   - Constante `IMAGE_REFERENCE_MAX_BYTES = 5 * 1024 * 1024` em contracts (para UI e API usarem o mesmo número).
2. **Runner**
   - `AgentRunnerInput.attachments?: string[]`; `runAgent` acrescenta `--file <path>` para cada anexo (máx. 4, defensivo).
   - Não alterar timeout, `safeEnv`, extração de texto nem os limites de prompt.
3. **`thumbnails-art.ts`**
   - Resolver a referência: `referenceAssetId` → asset (404 se não existir) → validar `mime.startsWith('image/')` e `size <= IMAGE_REFERENCE_MAX_BYTES` → caminho absoluto via storage.
   - `buildArtDirectorRequest`/`buildPromptRequest` recebem `hasReference` e incluem uma linha dizendo que a imagem anexada é a referência visual (preservar elementos, descrever no PROMPT).
   - `generateArtPrompt` e `generateThumbnailArt` passam `attachments: [path]` ao runner e `referenceAssetIds: [id]` ao `generateImage`.
   - Erro de referência inválida devolve `{ status: 'error', message }` legível (sem chamar agente/provider quando o problema é do arquivo).
4. **Provider OpenRouter**
   - Montar `input_references: [{ type: 'image_url', image_url: { url: 'data:<mime>;base64,<...>' } }]` quando houver `referenceAssetIds`.
   - Ler o arquivo com `fs.readFileSync` do caminho do storage (nunca caminho vindo do cliente).
   - Validar mime/tamanho de novo no provider (defesa em profundidade) e devolver `status:'error'` sem chamar a API se inválido.
   - OpenAI direto **não** recebe referência nesta task (fica `unsupported`/ignora) — documentar no código.
5. **Testes**
   - runner: `--file` aparece nos args quando há anexo e não aparece sem;
   - `thumbnails-art`: pedido menciona a referência; asset inexistente → erro sem chamar runner/provider; mime inválido → erro;
   - provider: com `referenceAssetIds`, o body tem `input_references` com data URL do mime correto; sem referência, o body continua `{ model, prompt, aspect_ratio }`;
   - regressão: fluxo sem referência idêntico ao atual.

## Especificação:
- Assets de referência precisam existir e pertencer ao conteúdo ou à biblioteca; não restringir por conteúdo além do que já existe.
- `path` do arquivo sempre pelo storage (`assetFilePath`), com `path.resolve` e checagem de prefixo do diretório de assets.
- Nada de dependência nova (sem `sharp`); limite de tamanho no lugar de resize.
- `manual` ignora referência (comportamento atual).
- Não alterar contratos existentes de forma breaking: todos os campos novos são opcionais.

## Critério de conclusão:
- [ ] `/art/prompt` e `/art` aceitam `referenceAssetId` e não mudam sem ele
- [ ] Agente recebe `--file` com o caminho real do asset
- [ ] OpenRouter recebe `input_references` com data URL base64
- [ ] Referência inválida (mime/tamanho/inexistente) gera erro legível sem custo de provider
- [ ] Testes, typecheck e lint passando
## Ao terminar: `pnpm harness finish 51-thumb-imagem-de-referencia-backend.md`
## Complexidade: alta

## Baseline (git)
- tasks/queue/26-p2-contratos-unicos.md
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- context/features/thumb-editor-rico/plan.md
- context/features/thumb-editor-rico/spec.md
- context/features/thumb-referencia/plan.md
- context/features/thumb-referencia/spec.md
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
- tasks/queue/51-thumb-imagem-de-referencia-backend.md
