# Task: asset gerado: custo e nome legivel
## Agente: `backend`
## Módulo: `assets`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/assets.ts`
- `packages/contracts/src/providers.ts`
- `packages/contracts/src/thumbnails.ts`
- `apps/api/src/storage/db.ts`
- `apps/api/src/storage/migrations.spec.ts`
- `apps/api/src/modules/assets/repository.ts`
- `apps/api/src/modules/providers/image-providers.ts`
- `apps/api/src/modules/assets/thumbnails-art.ts`
- `apps/api/src/modules/providers/routes.spec.ts`
- `apps/web/src/app/assets/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
## Depende de: [x] `42-provider-openrouter-de-imagem.md`
## Contexto para ler: context/modules/assets/context.md
## Skills a carregar: codegen.md + backend.md + data.md
## O que já existe:
- `image-providers.ts` — `openRouterImage()` já recebe `usage.cost` na resposta e **descarta**; `saveGenerated()` grava o asset com `name` = `input.prompt.slice(0,80)`, por isso a biblioteca mostra "Cinematic 16:9 thumbnail background, dark moody…".
- `thumbnails-art.ts:21-33` — carrega `title`/`format` do conteúdo (query direta) antes de chamar o agente; `generateThumbnailArt` devolve `ThumbnailArtResult` sem custo.
- `assets/repository.ts:101-114` — `createAsset` recebe um objeto inline (sem `costUsd`).
- `db.ts` — `MIGRATIONS` tem v1 (schema inicial) e v2 (`optional-hierarchy`); `assets` não tem coluna de custo.
- `providers.ts` — `ImageGenerateInput`/`ImageGenerateResult`; `thumbnails.ts` — `ThumbnailArtResult`.
- Teste real: OpenRouter devolveu PNG 1280×720 em 32s; custo estimado ~US$0,013 mas não foi registrado.

## O que criar:
1. **Custo**
   - Migração `version: 3` `asset-cost`: `ALTER TABLE assets ADD COLUMN cost_usd REAL`.
   - `Asset.costUsd: number | null` no contrato; `createAsset` aceita `costUsd?: number | null`; `assetFrom` mapeia.
   - `ImageGenerateResult.costUsd?: number`; `openRouterImage()` extrai `body.usage.cost` (número finito ≥ 0) e passa por `saveGenerated`.
   - `ThumbnailArtResult.costUsd?: number` propagado por `generateThumbnailArt`.
2. **Nome legível**
   - `ImageGenerateInput.name?: string` (opcional). `saveGenerated` usa `input.name` quando presente, senão mantém o fallback atual (prompt truncado).
   - `thumbnails-art.ts` passa `name: \`Arte — ${content.title}\`` (título já carregado na função).
3. **UI**
   - `/assets`: mostrar `US$ 0,013` ao lado de tamanho/mime quando `costUsd` existir (formatar com 3 casas; `—` quando null).
   - `/contents/[id]/thumbnails`: a mensagem de sucesso passa a incluir o custo quando presente (`Arte gerada e aplicada como fundo (US$ 0,013).`), sem quebrar quando ausente.

## Especificação:
- Migração idempotente pelo runner (`schema_migrations`), transação única, sem rebuild de tabela — `ALTER TABLE ... ADD COLUMN` é suficiente e preserva dados.
- OpenAI não retorna custo em USD: `costUsd` fica `undefined`/`null` — a UI não deve exibir "US$ NaN" nem placeholder estranho.
- Nome do asset: manter `<= 80` caracteres; quando o título for vazio, cair no fallback por prompt.
- Não mudar o comportamento do provider `manual` (custo nulo).
- `/assets` continua funcionando com assets antigos (sem `cost_usd`).
- Sem dependência nova.

## Critério de conclusão:
- [ ] Geração via OpenRouter grava `cost_usd` no asset (teste com fetch mockado devolvendo `usage.cost`)
- [ ] Asset criado pela arte de thumbnail chama-se `Arte — <título>` e traz `costUsd` na resposta
- [ ] Migração v2→v3 sobre banco populado preserva assets e adiciona a coluna
- [ ] `/assets` e `/thumbnails` exibem o custo sem quebrar quando ausente
- [ ] Testes, typecheck e lint passando
## Ao terminar: `pnpm harness finish 43-asset-gerado-custo-e-nome-legivel.md`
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
- tasks/done/42-provider-openrouter-de-imagem.md
- tasks/queue/43-asset-gerado-custo-e-nome-legivel.md
