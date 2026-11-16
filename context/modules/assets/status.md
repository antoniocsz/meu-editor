# assets — Status

## Handoff
- Feito: contratos de assets/thumbnails com fonte única (task 26) — `AssetPatchSchema` (com
  `minProperties: 1`), `ThumbnailConfigSchema`, `ThumbnailInputSchema` e
  `ThumbnailArtInputSchema` em `@saas/contracts`, tipos derivados via `Static<>`; as rotas
  `assets/routes.ts` e `assets/thumbnails.routes.ts` importam os schemas e não têm mais corpo
  local.
- Feito: `ASSET_KINDS` e `THUMBNAIL_WIDTH`/`THUMBNAIL_HEIGHT` como fonte única — usados pelo
  repositório (`thumbnails.ts`), pelo serviço de arte (`thumbnails-art.ts`) e como `default` do
  body de arte.
- Pendências: a página web de thumbnails (`apps/web/src/app/contents/[id]/thumbnails/page.tsx`)
  ainda repete `1280×720` no payload e no texto do editor; trocar pelas constantes de
  `@saas/contracts` numa task de UI.
- Decisões:
  - `minProperties: 1` do PATCH de thumbnail fica composto na rota
    (`{ ...ThumbnailInputSchema, minProperties: 1 }`): o schema é compartilhado com o POST e não
    pode receber `default` de dimensão, senão o PATCH sobrescreveria o canvas salvo.
  - `IMAGE_PROVIDER_IDS` usa `satisfies readonly ImageProviderId[]` para amarrar o enum do
    schema ao tipo de `providers.ts`.
  - `additionalProperties: false` preservado em todos os corpos; `enum` virou `anyOf` de
    literais (equivalente para o AJV).
- Feito: referência visual na arte (task 51) — `referenceAssetId` em `ThumbnailArtInputSchema` e
  `ThumbnailPromptInputSchema`, `referenceAssetIds` em `ImageGenerateInput` e
  `IMAGE_REFERENCE_MAX_BYTES` (5 MB) em `@saas/contracts`; `AgentRunnerInput.attachments` vira
  `--file <caminho>` no `opencode run` (via `buildAgentArgs`, teto de 4 anexos);
  `resolveArtReference` resolve o asset pelo storage e valida mime/tamanho/existência antes de
  chamar agente ou provider; `openRouterImage` monta `input_references` com data URL base64.
- Pendências: UI da referência (task 52) — prévia, remover e aviso de modelo multimodal;
  `/api/image-providers/generate` não expõe `referenceAssetIds` (rota fora do escopo da task 51),
  então a referência só chega ao provider pelo `/art`; OpenAI direto continua sem referência
  (entrada por imagem exigiria `/images/edits`, fora desta task).
- Decisões:
  - Caminho do arquivo sempre de `assetFilePath` + `path.resolve` com checagem de prefixo de
    `assetsRoot()`; caminho vindo do cliente nunca é usado.
  - Referência inválida (mime não-imagem, acima de 5 MB, arquivo ausente) devolve `status:'error'`
    com mensagem legível **antes** de qualquer chamada externa; asset inexistente continua 404
    (`NotFoundError`), como no resto da API.
  - `ThumbnailPromptOutcome` ficou com `runId` opcional: referência recusada não gera `AgentRun`.
  - `manual` e `openai` ignoram a referência (comentado no código); sem referência o body da
    OpenRouter continua exatamente `{ model, prompt, aspect_ratio }` (teste de regressão).
