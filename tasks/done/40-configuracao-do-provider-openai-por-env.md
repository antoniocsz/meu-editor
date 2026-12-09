# Task: configuracao do provider OpenAI por env
## Agente: `backend`
## Módulo: `providers`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `.env.example`
- `apps/api/src/server.ts`
- `apps/api/src/modules/providers/image-providers.ts`
- `apps/api/src/modules/providers/routes.spec.ts`
- `context/project/runbook.md`
## Depende de: [ ] `-`
## Contexto para ler: context/project/stack.md + context/project/runbook.md
## Skills a carregar: codegen.md + backend.md
## O que já existe:
- `image-providers.ts:94-151` — adaptador OpenAI implementado (`/v1/images/generations`, `b64_json`), tamanho derivado da proporção, salva como asset `image/png`.
- `image-providers.ts:108` — modelo vem de `process.env.OPENAI_IMAGE_MODEL ?? 'gpt-image-1'`.
- `.gitignore` já ignora `.env` e `.env.*` e libera `!.env.example`.
- Não existe `.env.example` no repo e a API não carrega `.env`: `apps/api` roda com `tsx watch src/server.ts` e depende de variável exportada no shell.
- `/configuracoes` (web) já mostra disponibilidade e motivo dos providers lendo `OPENAI_API_KEY`/`GEMINI_API_KEY`/`COMFYUI_URL`.

## O que criar:
- `.env.example` → todas as variáveis com comentário de uma linha: `OPENAI_API_KEY`, `OPENAI_IMAGE_MODEL` (default `gpt-image-1-mini`), `GEMINI_API_KEY` e `COMFYUI_URL` (marcadas como integração pendente), `DATA_DIR`, `PORT`, `ORCHESTRATOR` (`mock` desliga o agente). Nenhum valor real.
- `apps/api/src/server.ts` → carregar `.env` se existir, **sem dependência nova**: usar `process.loadEnvFile()` (Node 22) procurando `.env` no diretório atual e nos diretórios pais até a raiz do repo; envolver em try/catch para não quebrar quando o arquivo não existe. Variável já definida no ambiente tem precedência.
- `image-providers.ts` → default do modelo para `gpt-image-1-mini` (mais barato; `$0,011`/imagem contra `$0,042` do `gpt-image-1`) e comentário explicando que o id é sobrescrevível.
- `runbook.md` → preencher "Segredos e configuração" com a tabela de variáveis, onde vivem (`.env` local, gitignored) e a regra de nunca commitar chave.
- `routes.spec.ts` → teste de que o provider `openai` aparece como indisponível sem chave e disponível quando a env existe (usar `vi.stubEnv` e restaurar).

## Especificação:
- Sem `.env`, comportamento idêntico ao atual (nada quebra, nenhum log de erro).
- Com `.env` na raiz, `pnpm dev` passa a enxergar as variáveis sem exportar no shell.
- `process.loadEnvFile` não sobrescreve variável já presente no ambiente — manter essa semântica (útil para CI).
- Não logar o valor de nenhuma chave; se logar algo, só "env carregado de X" no nível debug.
- Não alterar `contracts` (a UI já lê `available`/`reason`).
- Nenhuma dependência nova (`dotenv` **não**).

## Critério de conclusão:
- [ ] `pnpm --filter @saas/app-api dev` sobe sem `.env` e sem erro
- [ ] Com `.env` na raiz, `GET /api/image-providers` marca `openai` como `available: true`
- [ ] Default de modelo é `gpt-image-1-mini` (e `OPENAI_IMAGE_MODEL` sobrescreve)
- [ ] `.env.example` não contém segredo real e `.gitignore` continua ignorando `.env`
- [ ] Testes, typecheck e lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 40-configuracao-do-provider-openai-por-env.md`
## Complexidade: baixa

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/active/39-harness-escopo-e-worktree-em-lotes-paralelos.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/done/37-responsivo-do-formulario-gerar-arte.md
- tasks/done/38-sidebar-com-navegacao-do-sistema.md
- tasks/queue/40-configuracao-do-provider-openai-por-env.md
