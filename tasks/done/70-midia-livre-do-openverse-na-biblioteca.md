# Task: midia livre do openverse na biblioteca
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/openverse.ts`
- `packages/contracts/src/assets.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/storage/db.ts`
- `apps/api/src/storage/migrations.spec.ts`
- `apps/api/src/modules/assets/repository.ts`
- `apps/api/src/modules/assets/routes.ts`
- `apps/api/src/modules/openverse/client.ts`
- `apps/api/src/modules/openverse/routes.ts`
- `apps/api/src/modules/openverse/routes.spec.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/server.ts`
- `apps/web/src/components/assets/openverse-search.tsx`
- `apps/web/src/app/assets/page.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `69-animacoes-de-entrada-e-saida-dos-destaques.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + codegen.md
## O que já existe:
- Biblioteca com upload (tipo real validado pelos bytes) e geração de imagem.
## O que criar:
- Busca de imagens e músicas de licença aberta no Openverse (API pública, sem chave), com filtro
  padrão "posso usar em vídeo comercial e modificar" (`license_type=commercial,modification`).
- Miniaturas via proxy da API (URL montada pelo id, sem SSRF).
- Importar: o cliente manda só `{ kind, id }`; a API busca o detalhe no Openverse, baixa o arquivo
  (http/https, sem hosts locais/privados, até 5 redirecionamentos, 50 MB, 60 s), valida o tipo
  pelos bytes e cria o asset com o crédito (autor, licença, links, texto de atribuição).
- Crédito guardado no asset (migração v4, `credit_json`), mostrado na Biblioteca com "Copiar
  crédito"; o pacote do render lista os créditos dos arquivos usados.
## Critério de conclusão:
- [x] Busca e importação com testes (fetch falso): crédito salvo, tipo validado, hosts privados recusados
- [x] Busca real no app importa uma imagem e uma música com crédito
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 70`
## Complexidade: média

## Baseline (git)
- tasks/queue/70-midia-livre-do-openverse-na-biblioteca.md
