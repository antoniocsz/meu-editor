# Task: provider openrouter de imagem
## Agente: `backend`
## Módulo: `providers`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/providers.ts`
- `packages/contracts/src/thumbnails.ts`
- `apps/api/src/modules/providers/image-providers.ts`
- `apps/api/src/modules/providers/routes.ts`
- `apps/api/src/modules/providers/routes.spec.ts`
- `apps/web/src/app/configuracoes/page.tsx`
- `.env.example`
- `context/project/runbook.md`
## Depende de: [x] `40-configuracao-do-provider-openai-por-env.md`
## Contexto para ler: context/modules/providers/context.md
## Skills a carregar: codegen.md + backend.md + testing.md
## O que já existe:
- `image-providers.ts:16-38` — `listProviders()` devolve `manual`, `openai`, `gemini`, `comfyui` com `available`/`reason`.
- `image-providers.ts:94-151` — `openAiImage()` (referência de estrutura a copiar): `fetch`, erro com status + 240 chars do corpo, `saveGenerated(db, input, buffer, mime, ext, name, tags)`.
- `image-providers.ts:159-175` — `manual` gera SVG; `:177-191` — providers não implementados devolvem `unsupported`.
- `providers.ts` — `ImageProviderId = 'manual' | 'openai' | 'gemini' | 'comfyui'`; `ImageGenerateInput` tem `width`/`height` opcionais.
- `configuracoes/page.tsx:27-46` — três `Record<ImageProviderId, ...>` (`IMPLEMENTED`, `PROVIDER_ENV`, `PROVIDER_NOTE`) e skeleton de 4 linhas (`:50`); o `Record` força atualizar todos ao adicionar um id.
- `.env.example` — criado na task 40 com `OPENAI_API_KEY`/`OPENAI_IMAGE_MODEL` comentados.
- `runbook.md` — seção "Segredos e configuração" com tabela de variáveis.

## O que criar:
- `providers.ts` → `'openrouter'` em `ImageProviderId` e campo opcional `model?: string` em `ImageProviderInfo` (para a UI mostrar qual modelo está configurado sem abrir o `.env`).
- `image-providers.ts` → entrada `openrouter` em `listProviders()` (`available: Boolean(OPENROUTER_API_KEY)`, `reason: 'defina OPENROUTER_API_KEY'`, `model` resolvido) e `openRouterImage()` chamando `POST https://openrouter.ai/api/v1/images`:
  - corpo: `{ model, prompt, aspect_ratio }`;
  - `model` = `process.env.OPENROUTER_IMAGE_MODEL ?? 'openai/gpt-image-2'` (medido em ~$0,006–0,0135/imagem, o mais barato da comparação oficial);
  - `aspect_ratio` derivado de `width`/`height` (mapa por proporção mais próxima: `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `21:9`; default `1:1` quando ausente);
  - resposta: `data[0].b64_json` + `data[0].media_type` (fallback `image/png`); extensão derivada do mime (`png`/`jpg`/`webp`);
  - `AbortSignal.timeout(120_000)`; erro com status + 240 chars do corpo, igual ao adaptador OpenAI.
- `routes.spec.ts` → testes com `vi.stubGlobal('fetch', ...)` (sem chamar rede): sucesso salva asset com o mime retornado; 401 vira `status: 'error'` com a mensagem; `aspect_ratio` correto para 1280×720 e 1080×1920; `listProviders` reflete a env.
- `configuracoes/page.tsx` → `openrouter` nos três records (implementado), exibir `provider.model` quando existir e ajustar o skeleton para 5.
- `.env.example` / `runbook.md` → `OPENROUTER_API_KEY` e `OPENROUTER_IMAGE_MODEL` (default documentado).

## Especificação:
- Não alterar o adaptador OpenAI nem o `manual`; os três coexistem e a escolha é do usuário no seletor.
- Nenhuma dependência nova; nenhum SDK do OpenRouter — `fetch` nativo.
- Não logar chave; a mensagem de erro pode conter o corpo da resposta (sem header de autorização).
- `saveGenerated` continua sendo o único caminho de persistência (mesmas tags `generated` + id do provider).
- Custos: não persistir `usage.cost` nesta task (fica para um follow-up de telemetria), mas não descartar a resposta de forma que impeça lê-lo depois.
- A página de Configurações continua somente leitura e sem mudança de layout além da linha nova.

## Critério de conclusão:
- [x] `GET /api/image-providers` lista `openrouter` com disponibilidade correta e o modelo configurado
- [x] `POST` de geração com `provider: 'openrouter'` salva asset com mime/extensão corretos (teste com fetch mockado)
- [x] `aspect_ratio` derivado corretamente de 1280×720 e 1080×1920
- [x] Erro HTTP vira `status: 'error'` com mensagem legível
- [x] `/configuracoes` mostra OpenRouter como implementado, com a env e o modelo
- [x] Testes, typecheck e lint passando
## Ao terminar: `pnpm harness finish 42-provider-openrouter-de-imagem.md`
## Complexidade: média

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
- tasks/done/41-thumbnails-usar-constantes-de-canvas.md
- tasks/queue/42-provider-openrouter-de-imagem.md

## Handoff

- Feito: `openrouter` em `ImageProviderId` (+ `ImageProviderInfo.model`), adaptador
  `openRouterImage()` com `fetch` nativo/`AbortSignal.timeout(120_000)`/erro com status + 240
  chars, `aspect_ratio` por proporção mais próxima (`1:1` default), extensão derivada do
  `media_type`; 4 testes novos com `vi.stubGlobal('fetch')`; `/configuracoes` com a linha do
  provider (env + modelo) e skeleton de 5; `.env.example` e runbook com
  `OPENROUTER_API_KEY`/`OPENROUTER_IMAGE_MODEL`.
- Escopo estendido com aprovação: `apps/api/src/modules/providers/routes.ts` (enum do schema,
  sem ele o POST devolve 400) e `packages/contracts/src/thumbnails.ts` (`IMAGE_PROVIDER_IDS`,
  sem ele o typecheck do web falha e a arte de thumbnail rejeita o provider).
- Pendências: persistir `usage.cost` em telemetria (resposta já tipada com `usage`); adaptadores
  `gemini`/`comfyui` seguem só como disponibilidade.
- Decisões: sem SDK do OpenRouter e sem dependência nova; `saveGenerated` continua único caminho
  de persistência (tags `generated` + `openrouter`); chave nunca aparece em log/mensagem.
- Validações: `@saas/app-api` 88 testes verdes (10 em `providers`), `pnpm typecheck` e
  `pnpm lint` sem erros (só warnings `max-len` pré-existentes), `pnpm build` executado.
