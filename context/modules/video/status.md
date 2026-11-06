# video — Status

## Handoff
- Feito: contratos de timeline em TypeBox com fonte única (task 26) — `VideoClipSchema`,
  `VideoCaptionSchema`, `VideoOverlaySchema` e `VideoProjectInputSchema` vivem em
  `@saas/contracts` e os tipos derivam via `Static<>`; `apps/api/src/modules/video/routes.ts`
  não mantém mais JSON Schema local.
- Feito: `VideoClip.volume` opcional no tipo e no schema, com `default: 1` — o AJV do Fastify
  preenche o valor antes do repositório e o renderer já usava `?? 1`.
- Pendências: nenhuma.
- Decisões:
  - `default` no schema em vez de endurecer `required` — preserva o comportamento para payloads
    que hoje passam sem `volume`.
  - Tipo derivado por `Static<>`; o Fastify continua sendo o único validador (sem `Value.Parse`).
  - `position` virou `anyOf` de literais (representação do TypeBox para enum), equivalente para
    o AJV.
  - Teste de contrato em `apps/api/src/contracts.spec.ts` cobre PUT sem `volume` (default 1),
    PATCH de asset, `minProperties` dos patches e arte com provider obrigatório.
