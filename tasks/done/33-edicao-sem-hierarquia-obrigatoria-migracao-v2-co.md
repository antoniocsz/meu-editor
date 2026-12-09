# Task: edicao sem hierarquia obrigatoria (migracao v2 + contratos)
## Agente: `backend`
## Módulo: `studio`
## Feature: edicao-primeiro
## Prioridade: P0
## Tipo: feat
## ACs: AC-1, AC-2, AC-3, AC-4, AC-7
## Escopo (arquivos que esta task vai tocar):
- `apps/api/src/storage/db.ts`
- `apps/api/src/storage/migrations.spec.ts`
- `apps/api/src/modules/studio/repository.ts`
- `apps/api/src/modules/studio/routes.ts`
- `apps/api/src/modules/studio/routes.spec.ts`
- `packages/contracts/src/studio.ts`
## Depende de: [ ] `-`
## Contexto para ler: context/modules/studio/context.md + context/features/edicao-primeiro/{spec,plan}.md
## Skills a carregar: codegen.md + backend.md + data.md
## O que já existe:
- `db.ts:43-177` — `INITIAL_SCHEMA` (migração v1) com `products.brand_id NOT NULL`, `campaigns.product_id NOT NULL`, `contents.campaign_id NOT NULL`, todos `ON DELETE CASCADE`; `MIGRATIONS` só tem a v1.
- `packages/contracts/src/studio.ts` — `Content.campaignId: string`, `ContentInput.campaignId: string` (idem `productId`/`brandId`).
- `apps/api/src/modules/studio/routes.ts:74-77` — `POST /api/contents` exige `['campaignId','title','format']`.
- `repository.ts:274-296` — `createContent`/`updateContent` assumem `campaignId` presente.
- Specs existentes (`writing`, `video`, `render`, `assets/*`) já enviam `campaignId` — precisam continuar compilando.

## O que criar:
- `db.ts` → migração `version: 2`, nome `optional-hierarchy`, que reconstrói `products`, `campaigns` e `contents` com as FKs anuláveis e `ON DELETE SET NULL` (SQLite: `CREATE TABLE _new` → `INSERT INTO _new SELECT ...` → `DROP` → `ALTER TABLE ... RENAME`), preservando os dados e os índices (`idx_products_brand`, `idx_campaigns_product`, `idx_contents_campaign`).
- `packages/contracts/src/studio.ts` → `Brand`/`Product`/`Campaign` mantêm o campo mas com tipo `string | null`; `ProductInput.brandId?`, `CampaignInput.productId?`, `ContentInput.campaignId?` passam a aceitar `null`.
- `repository.ts` → normalizar `?? null` em create/update; `listContents` continua filtrando por campanha quando recebe o parâmetro.
- `routes.ts` → `POST /api/contents` com `required: ['title','format']` e `campaignId: { type: ['string','null'] }`; idem para `brandId` em products e `productId` em campaigns.
- `migrations.spec.ts` / `routes.spec.ts` → cobrir migração de banco v1 populado e criação sem campanha.

## Especificação:
Regras:
- Migração roda em transação e é idempotente no sentido de "aplicada uma vez" (tabela `schema_migrations` já controla).
- `PRAGMA foreign_keys` deve ser desativado durante a reconstrução e restaurado ao final — sem isso o `RENAME` falha ou cascateia.
- Nenhum dado existente pode ser perdido: teste deve popular v1, rodar a v2 e comparar contagens + FKs.
- `POST /api/contents` sem `campaignId` retorna 201 com `campaignId: null`.
- `DELETE /api/campaigns/:id` não remove o conteúdo: o conteúdo passa a ter `campaignId: null`.
- Não alterar os endpoints de `writing`, `video`, `render` nem `assets`.

## Critério de conclusão:
- [ ] `POST /api/contents` com `{ title, format }` → 201, `campaignId === null`
- [ ] `DELETE /api/campaigns/:id` mantém a edição, com `campaignId === null`
- [ ] Migração sobre banco v1 populado preserva contagens e vínculos
- [ ] `pnpm harness check --db` passando
- [ ] Typecheck + lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md`
## Complexidade: alta

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/active/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/queue/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/queue/34-home-com-foco-em-edicoes-e-criacao-rapida.md
