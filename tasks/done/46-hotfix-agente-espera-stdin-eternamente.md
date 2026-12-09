# Task: hotfix: agente espera stdin eternamente
## Agente: `backend`
## Módulo: `orchestration`
## Feature: studio-mvp
## Prioridade: P0
## Tipo: fix
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/api/src/modules/orchestration/runner.ts`
- `apps/api/src/modules/orchestration/routes.spec.ts`
## Depende de: [x] `44-art-timeouts-coerentes-e-agente-nao-bloqueante.md`
## Contexto para ler: context/modules/orchestration/context.md
## Skills a carregar: codegen.md + backend.md
## O que já existe:
- `runner.ts:196-200` — `spawn(input.bin, input.args, { cwd, shell: false, env })` **sem `stdio`**. O default do `spawn` é `['pipe','pipe','pipe']`, então o filho recebe um stdin aberto que nunca é fechado.
- `opencode run` espera **EOF no stdin** antes de responder. Resultado: o processo fica parado até o timeout de 180s.
- Evidência medida agora, com o binário real (`%APPDATA%\npm\node_modules\@opencode\cli\bin\opencode.exe`):
  - `stdio: ['pipe','pipe','pipe']` → **HUNG** (morto aos 25s pelo teste);
  - `stdio: ['ignore','pipe','pipe']` → respondeu em **2,6s**.
- Evidência no banco real (`apps/api/data/meu-editor.db`): 4 execuções em 13/11 03:06–03:08 com `timeout ao executar o agente após 180s` e saída vazia; em 11/11 (antes da mudança para `spawn`) havia 4 execuções `done`.
- Regressão introduzida na task 44 ao trocar `spawnSync` por `spawn` por causa do bloqueio do event loop.

## O que criar:
- `runner.ts` → `stdio: ['ignore', 'pipe', 'pipe']` e `windowsHide: true` no `spawn` de `runAgentProcess`. Comentar em uma linha o motivo (sem isso o CLI espera stdin).
- `routes.spec.ts` → teste de regressão que roda `runAgentProcess` com `bin: process.execPath` e `args: ['-e', 'process.stdin.resume()']`:
  - com stdin ignorado, o processo recebe EOF e sai sozinho → resolve rápido (bem abaixo do `timeoutMs`);
  - o teste falha no código atual (o processo ficaria até o timeout).

## Especificação:
- Nada além disso: não mudar timeouts, `safeEnv`, extração de texto, limites de prompt nem a assinatura de `runAgent`.
- O `stdout`/`stderr` continuam em pipe (são lidos pela Promise).
- Não usar `shell: true`.
- `windowsHide: true` evita abrir janela de console no Windows a cada execução.

## Critério de conclusão:
- [ ] `runAgentProcess` com stdin ignorado resolve em < 5s para um filho que lê stdin
- [ ] Teste de regressão novo falha no comportamento antigo e passa no novo
- [ ] Geração de arte real responde em segundos (agente), sem timeout de 180s
- [ ] Testes, typecheck e lint passando
## Ao terminar: `pnpm harness finish 46-hotfix-agente-espera-stdin-eternamente.md`
## Complexidade: baixa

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
- tasks/done/44-art-timeouts-coerentes-e-agente-nao-bloqueante.md
- tasks/done/45-art-director-prompt-fiel-ao-briefing.md
- tasks/queue/46-hotfix-agente-espera-stdin-eternamente.md
