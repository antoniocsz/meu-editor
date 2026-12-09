# Plano: edicao-primeiro

> Decisões técnicas da feature (derivado da spec). Criado em 2026-11-05.

## Abordagem

Inverter a hierarquia no banco e depois na UI — nessa ordem, para a UI nunca depender de um
contrato que ainda não existe.

1. **Migração v2** em `apps/api/src/storage/db.ts`: recria `products`, `campaigns` e `contents`
   com as FKs nullable e `ON DELETE SET NULL`, copiando os dados existentes (SQLite não altera
   constraint in-place: `CREATE TABLE novo` → `INSERT ... SELECT` → `DROP` → `RENAME`).
2. **Contratos** (`packages/contracts/src/studio.ts`): `campaignId`/`productId`/`brandId` passam a
   `string | null`; nos inputs viram opcionais. Mantém-se o campo presente (opcional), então os
   chamadores existentes (specs de `writing`, `video`, `render`, `assets`) continuam compilando.
3. **Repositório/rotas** (`apps/api/src/modules/studio`): normalizar `null` na criação/atualização;
   `campaignId` deixa de ser `required` no JSON Schema do `POST /api/contents`.
4. **Home** (`apps/web/src/app/page.tsx` + `create-wizard.tsx`): lista de edições no topo com
   "Nova edição" (título + formato); cadastros movidos para seção recolhida (`<details>` ou card
   colapsável); `onboarding.tsx` deixa de repetir a escada de 4 passos.

Alternativa descartada: criar marca/produto/campanha "Pessoal" nos bastidores. Evita migração mas
polui as listas de cadastro e esconde a decisão de modelagem.

## Módulos e arquivos afetados

- `context/modules/studio/` — muda o modelo de dados e a home; atualizar `context.md`/`status.md`.
- `apps/api/src/storage/db.ts` — migração v2.
- `packages/contracts/src/studio.ts` — contratos com referências opcionais.
- `apps/api/src/modules/studio/{repository,routes,routes.spec}.ts`.
- `apps/web/src/app/page.tsx`, `apps/web/src/components/{create-wizard,onboarding}.tsx`.

## Ordem de tasks

1. `29-edicao-sem-hierarquia` (backend: migração + contratos + rotas) — depende de: —
2. `30-home-foco-edicao` (frontend: home + criação rápida + onboarding) — depende de: 29

Independente desta feature: `27-assets-inputs` (fix de layout da página de Assets).

## Riscos

- **Migração destrutiva em banco existente.** Mitigar com transação única, `PRAGMA foreign_keys`
  desligado durante o `RENAME` e teste de migração sobre banco v1 populado (`migrations.spec.ts`).
- **Perda silenciosa de vínculo:** `SET NULL` troca um erro visível (edição sumida) por um vínculo
  nulo. Mitigar exibindo "sem campanha" na UI em vez de omitir o campo.
- **Divergência de contrato:** se a UI for feita antes da API, `campaignId` obrigatório quebra a
  criação rápida. Por isso a ordem 29 → 30 é obrigatória na execução.
