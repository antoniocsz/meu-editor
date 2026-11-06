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
