# studio — Status

## Handoff
- Feito: hierarquia opcional (task 33) — migração v2 reconstrói `products`, `campaigns` e
  `contents` com FKs anuláveis e `ON DELETE SET NULL`; contratos aceitam `null`; repositório e
  rotas normalizam `undefined` → mantém, `null` → desvincula; `POST /api/contents` conclui só com
  `title` + `format`.
- Feito: home com foco em edições (task 34) — `app/page.tsx` abre com "Nova edição" (título +
  formato, um passo) e lista de edições com formato, campanha (ou "sem campanha"), status e
  "Abrir" primário; contadores de marca/produto/campanha saíram do header; cadastros movidos para
  `<details id="contexto-marketing">` recolhido, com `create-wizard.tsx` reduzido a três forms
  independentes (marca → produto → campanha) e `onboarding.tsx` virou uma linha de dica
  descartável.
- Pendências: nenhuma.
- Decisões:
  - `runMigrations` desliga `PRAGMA foreign_keys` antes do `BEGIN` e restaura ao final de cada
    migração — sem isso o `DROP TABLE` das tabelas antigas cascatearia os filhos.
  - PATCH distingue `undefined` (mantém) de `null` (desvincula) para permitir remover o vínculo
    sem apagar a edição.
  - `DELETE` de marca/produto/campanha passa a desvincular (SET NULL) em vez de apagar.
  - Home: criar edição não pede taxonomia; `campaignId` nulo aparece como "sem campanha" na
    lista e o vínculo é atribuído na própria edição, fora da home.
  - Confirmações de exclusão de marca/produto/campanha descrevem o SET NULL ("ficam sem
    marca/produto/campanha", "as edições não são apagadas") em vez de prometer cascata.
