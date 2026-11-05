# studio — Status

## Handoff
- Feito: hierarquia opcional (task 33) — migração v2 reconstrói `products`, `campaigns` e
  `contents` com FKs anuláveis e `ON DELETE SET NULL`; contratos aceitam `null`; repositório e
  rotas normalizam `undefined` → mantém, `null` → desvincula; `POST /api/contents` conclui só com
  `title` + `format`.
- Pendências: home com foco em edições e seção secundária de cadastros (task 34, frontend).
- Decisões:
  - `runMigrations` desliga `PRAGMA foreign_keys` antes do `BEGIN` e restaura ao final de cada
    migração — sem isso o `DROP TABLE` das tabelas antigas cascatearia os filhos.
  - PATCH distingue `undefined` (mantém) de `null` (desvincula) para permitir remover o vínculo
    sem apagar a edição.
  - `DELETE` de marca/produto/campanha passa a desvincular (SET NULL) em vez de apagar.
