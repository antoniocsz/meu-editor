# Task: P2 — Contratos TypeScript + schema com fonte única
## Agente: `backend`
## Módulo: `video`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: refactor
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/package.json`
- `packages/contracts/src/video.ts`
- `packages/contracts/src/assets.ts`
- `packages/contracts/src/thumbnails.ts`
- `apps/api/src/modules/video/routes.ts`
- `apps/api/src/modules/assets/thumbnails.routes.ts`
- `apps/api/src/modules/assets/routes.ts`
- `pnpm-lock.yaml`
- `apps/api/src/contracts.spec.ts`
- `apps/api/src/modules/assets/thumbnails.ts`
- `apps/api/src/modules/assets/thumbnails-art.ts`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
## Depende de: [x] `25-p2-paginacao.md`
## Contexto para ler: context/modules/video/context.md + context/modules/assets/context.md
## Skills a carregar: codegen.md + backend.md + data.md
## O que já existe:
- Schemas JSON escritos à mão, duplicando os tipos:
  - `apps/api/src/modules/video/routes.ts:6-58` — `clipSchema`/`captionSchema`/`overlaySchema`/`bodySchema`.
  - `apps/api/src/modules/assets/thumbnails.routes.ts:14-58` — `configSchema`/`createBody`/`patchBody`/`artBody`.
  - `apps/api/src/modules/assets/routes.ts:38-60` — `patchBody`/`listQuerySchema`.
- Tipos em `packages/contracts/src/{video,assets,thumbnails}.ts`.
- Divergências conhecidas: `VideoClip.volume` é **obrigatório** no TS (`video.ts:7`) e **opcional** no schema (`routes.ts:8`), com default 1 no repositório (`video/repository.ts:125,139`); dimensões do canvas repetidas como constantes soltas (1080×1920) em repositório e schema.
- `packages/contracts` não tem dependências de runtime hoje (só `typescript` em dev).

## O que criar:
- Adicionar `@sinclair/typebox` como dependência de runtime de `@saas/contracts` (única dependência nova, zero dependências transitivas). Instalação autorizada nesta task; nenhum outro pacote.
- `video.ts` → schemas TypeBox (`VideoClipSchema`, `VideoCaptionSchema`, `VideoOverlaySchema`, `VideoProjectInputSchema`) e tipos derivados com `Static<>`. `volume` passa a ser **opcional com default 1** nos dois lados (tipo e schema), refletindo o comportamento atual do repositório.
- `assets.ts` → `AssetPatchSchema` (com `minProperties: 1`) e tipo `AssetPatch` derivado.
- `thumbnails.ts` → `ThumbnailConfigSchema`, `ThumbnailInputSchema`, `ThumbnailArtInputSchema` + tipos derivados; constantes de canvas (`THUMBNAIL_WIDTH = 1280`, `THUMBNAIL_HEIGHT = 720`) como fonte única, usadas por rota e (se importável sem ciclo) pelo repositório.
- `apps/api/.../video/routes.ts`, `assets/thumbnails.routes.ts`, `assets/routes.ts` → importar os schemas de `@saas/contracts` e apagar as definições locais.

## Especificação:
- `pnpm harness check --barrel` deve continuar verde: exportar os schemas e tipos pelo barrel `packages/contracts/src/index.ts` se necessário (o barrel já é o entry dos contratos).
- **Nenhuma mudança de comportamento em runtime** para payloads que hoje passam. Onde o schema era mais frouxo que o tipo (ex.: `volume`), alinhar na direção do que o repositório já faz (default), não endurecer o schema.
- TypeBox gera JSON Schema puro — não usar `Value.Parse`/validação dupla; o Fastify continua validando. TypeScript resolve o tipo estático.
- `additionalProperties: false` preservado em todos os corpos.
- Não alterar rotas de `writing`, `render` ou `orchestration` nesta task.
- Não adicionar `zod` nem `fastify-type-provider-*`.

## Critério de conclusão:
- [ ] Nenhum objeto JSON Schema de body duplicado nos 3 arquivos de rota (tudo importado de `@saas/contracts`)
- [ ] `VideoClip.volume` opcional no tipo e no schema, com default 1 aplicado no repositório
- [ ] Constantes de dimensão da thumbnail em um único lugar
- [ ] Payload que passa no schema satisfaz o tipo (teste de contrato com `app.inject`)
- [ ] Testes, typecheck e lint passando
## Ao terminar: rodar `pnpm harness finish 26-p2-contratos-unicos.md --handoff "<resumo>"`
## Complexidade: média

## Baseline (git)
- tasks/queue/26-p2-contratos-unicos.md
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/done/37-responsivo-do-formulario-gerar-arte.md
- tasks/done/38-sidebar-com-navegacao-do-sistema.md
- tasks/done/39-harness-escopo-e-worktree-em-lotes-paralelos.md
- tasks/done/40-configuracao-do-provider-openai-por-env.md
