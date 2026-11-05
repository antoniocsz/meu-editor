# Task: P2 — Thumbnail com arte gerada por agente + provider
## Agente: `backend` + `frontend`
## Módulo: `assets`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## Escopo:
- `apps/api/src/modules/assets/thumbnails-art.ts`
- `apps/api/src/modules/assets/thumbnails.routes.ts`
- `packages/contracts/src/thumbnails.ts`
- `apps/api/src/modules/assets/thumbnails-art.spec.ts`
- `apps/api/src/modules/providers/image-providers.ts`
- `apps/api/src/modules/providers/routes.ts`
- `apps/api/src/modules/providers/routes.spec.ts`
- `apps/api/src/modules/orchestration/runner.ts`
- `apps/api/src/modules/orchestration/routes.spec.ts`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
## Depende de: [ ] 30-p2-fluxo-conteudo.md
## O que criar:
- `POST /api/contents/:contentId/thumbnails/art`: agente `art-director` cria o prompt visual, provider gera a imagem, asset vira fundo da thumbnail; registra o AgentRun.
- Implementar provider OpenAI Images de verdade (quando `OPENAI_API_KEY` existir) e manter manual como fallback local; erros claros.
- UI: briefing, provider, modelo, botão “Gerar arte com agente”, preview do prompt e aplicação automática como fundo.
## Critério de conclusão:
- [ ] pipeline grava run, prompt e asset
- [ ] provider manual funciona offline; OpenAI retorna erro claro sem chave
- [ ] botão desabilita durante a geração e aplica o fundo ao concluir
- [ ] testes verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 31 --handoff "<resumo>"`
