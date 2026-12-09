# Plano: thumb-referencia

> Decisões técnicas da feature (derivado da spec). Criado em 2026-11-16.

## Abordagem

Backend primeiro (o contrato novo precisa existir para a UI compilar), depois a UI.

### Referência no prompt (multimodal)

- `AgentRunnerInput` ganha `attachments?: string[]` (caminhos absolutos).
- `runAgent` adiciona `--file <path>` por anexo (o CLI já suporta, verificado em `opencode run --help`).
- `buildArtDirectorRequest`/`buildPromptRequest` recebem `hasReference: boolean` e incluem uma linha: a imagem anexada
  é a referência visual; descreva-a no PROMPT e preserve seus elementos.
- Só funciona com modelo multimodal (`mimo-v2.6-flash`). A UI avisa; o backend não bloqueia (o modelo erra a chamada e o
  erro volta legível).

### Referência na geração

- `ImageGenerateInput` ganha `referenceAssetIds?: string[]`.
- No adaptador OpenRouter: carregar cada asset (`getAssetFile`/`assetFilePath`), ler o arquivo, montar data URL
  (`data:<mime>;base64,...`) e enviar em `input_references: [{ type: 'image_url', image_url: { url } }]`.
- Guardas: só `image/*`, arquivo existente, **≤ 5 MB** por arquivo (base64 cresce ~33%); erro claro em `status:'error'`
  sem chamar o provider.
- Modelos têm limite de referências (gpt-image 16, gemini 14, flux 8/4, grok 3, recraft/krea/MAI 1) — o MVP usa 1, então
  qualquer modelo suportado atende. Não suportado → erro do provider volta como mensagem.

### UI

- Select com assets de imagem do conteúdo/biblioteca + `FileInput` para enviar (reusa `POST /api/assets` multipart com
  `contentId`, `kind` inferido).
- Prévia 64×64 via `/api/assets/:id/file`, botão remover.
- Passa `referenceAssetId` para `/art/prompt` e `/art`.

## Módulos e arquivos afetados

- `packages/contracts/src/thumbnails.ts`, `packages/contracts/src/providers.ts`
- `apps/api/src/modules/orchestration/runner.ts`
- `apps/api/src/modules/assets/thumbnails-art.ts`
- `apps/api/src/modules/providers/image-providers.ts`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/components/ui/file-input.tsx` (expor `onFileChange` para uso fora de `<form>`)

## Ordem de tasks

1. `51-thumb-referencia-backend` — depende de: —
2. `52-thumb-referencia-ui` — depende de: 51

## Riscos

- **Payload grande**: base64 de PNG 2 MB → 2,7 MB no corpo. Limite de 5 MB e mensagem clara; sem resize nesta versão.
- **Modelo não multimodal**: se o usuário mantiver `glm`, o agente pode ignorar a imagem. A UI avisa e sugere MiMo.
- **Arquivo fora do DATA_DIR**: usar sempre o caminho resolvido pelo storage, nunca caminho vindo do cliente.
- **Custo**: referência adiciona tokens de entrada na imagem; o custo real continua vindo de `usage.cost`.
