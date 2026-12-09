# Task: art: timeouts coerentes e agente nao bloqueante
## Agente: `backend`
## Módulo: `assets`
## Feature: studio-mvp
## Prioridade: P0
## Tipo: fix
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/api-client/src/index.ts`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/app/assets/page.tsx`
- `apps/api/src/modules/orchestration/runner.ts`
- `apps/api/src/modules/orchestration/routes.ts`
- `apps/api/src/modules/assets/thumbnails-art.ts`
- `apps/api/src/modules/providers/image-providers.ts`
- `apps/api/src/modules/orchestration/routes.spec.ts`
- `apps/api/src/modules/providers/routes.spec.ts`
## Depende de: [x] `43-asset-gerado-custo-e-nome-legivel.md`
## Contexto para ler: context/modules/assets/context.md + context/modules/orchestration/context.md
## Skills a carregar: codegen.md + backend.md + performance.md
## O que já existe:
- `packages/api-client/src/index.ts:33` — `timeoutMs ?? 30_000`; `post`/`put`/`patch` não aceitam timeout por chamada.
- `apps/web/.../thumbnails/page.tsx` — chama `api.post('/contents/:id/thumbnails/art')` sem override; gera em 32s+ (agente + imagem), estourando os 30s e mostrando "tempo esgotado após 30s".
- `apps/web/src/app/assets/page.tsx` — chama `/api/image-providers/generate`, mesmo problema.
- `apps/api/src/modules/orchestration/runner.ts:189` — `spawnSync` com `timeout: 180_000`: bloqueia o event loop do Node por toda a chamada do agente.
- `apps/api/src/modules/providers/image-providers.ts:132,232` — `AbortSignal.timeout(120_000)` (OpenAI e OpenRouter).
- Fluxo real medido: geração de arte = **32s** (agente + OpenRouter), com picos possíveis acima de 60s.

## O que criar:
1. **Timeout por chamada no cliente**
   - `createApiClient`: `request` aceita `{ timeoutMs?: number }`; `get/post/put/patch/delete/upload` aceitam esse último parâmetro opcional. Sem opção, mantém 30s.
   - As chamadas de geração (`thumbnails/page.tsx` para `/thumbnails/art` e `assets/page.tsx` para `/image-providers/generate`) passam `timeoutMs: 360_000` (6 min).
2. **Agente assíncrono**
   - `runner.ts`: trocar `spawnSync` por `spawn` + Promise (coleta de stdout/stderr, `maxBuffer` equivalente, kill no timeout). `runAgent` vira `async` e devolve `Promise<AgentRunnerOutput>`. Manter `safeEnv()`, `resolveOpencodeBin()`, a extração de texto e os limites de prompt atuais.
   - Ajustar chamadores (`orchestration/routes.ts`, `assets/thumbnails-art.ts`) para `await`.
3. **Orçamento coerente**
   - Agente: 180s; provider de imagem: 180s; cliente: 360s. Documentar em comentário curto no runner/cliente (pior caso = 360s).
   - `df`/`render` não entram nesta task.

## Especificação:
- O comportamento sem opção de timeout precisa continuar idêntico (30s) — usado por todas as outras chamadas.
- `spawn` deve usar `{ shell: false, env: safeEnv(), cwd: projectRoot() }` como hoje; o timeout deve matar o processo (`child.kill('SIGKILL')`) e devolver erro legível (`timeout ao executar o agente após 180s`).
- `runAgent` continua retornando `{ output, error }` — nada de mudar contratos.
- Não alterar `ORCHESTRATOR=mock` (deve continuar respondendo na hora, agora em Promise).
- Nenhuma dependência nova.
- Cuidar de concorrência: duas gerações simultâneas não podem compartilhar buffer/estado global.

## Critério de conclusão:
- [ ] `api.post(..., { timeoutMs: 360_000 })` disponível e usado nas duas chamadas longas
- [ ] `runAgent` é assíncrono e não bloqueia: durante uma geração, `GET /api/health` (ou `/api/image-providers`) responde normalmente (teste com agente mockado/demorado)
- [ ] Timeout do agente devolve erro legível, sem travar o processo
- [ ] Testes existentes verdes; novos testes cobrem timeout por chamada e agente async
- [ ] Typecheck, lint e build passando
## Ao terminar: `pnpm harness finish 44-art-timeouts-coerentes-e-agente-nao-bloqueante.md`
## Complexidade: alta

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
- tasks/done/43-asset-gerado-custo-e-nome-legivel.md
- tasks/queue/44-art-timeouts-coerentes-e-agente-nao-bloqueante.md
