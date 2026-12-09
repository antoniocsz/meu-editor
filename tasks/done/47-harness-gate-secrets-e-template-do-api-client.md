# Task: harness: gate secrets e template do api-client
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: fix
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `scripts/harness/src/lib/redact.js`
- `scripts/harness/src/lib/pipeline.js`
- `scripts/harness/src/lib/worktree.js`
- `scripts/harness/templates/project/web/packages/api-client/src/index.ts`
- `scripts/harness/tests/redact.test.js`
- `scripts/harness/tests/templates.test.js`
- `scripts/harness/tests/worktree.test.js`
## Depende de: [x] `46-hotfix-agente-espera-stdin-eternamente.md`
## Contexto para ler: scripts/harness/src/lib/gates.js + scripts/harness/tests/helpers.js
## Skills a carregar: codegen.md + backend.md + testing.md
## O que já existe:
1. **Gate `secrets` quebra com `.env` local** — `redact.js:79-115` percorre a árvore inteira com `SKIP_DIRS` fixo, sem consultar o git. Como `.env` é gitignored mas está no disco, qualquer `harness finish` reprova com `possíveis segredos: .env:1`. Foi contornado nas últimas 4 tasks movendo o arquivo para fora do repo.
2. **`next-env.d.ts` suja o escopo** — `next build` reescreve `apps/web/next-env.d.ts` (arquivo gerado, versionado) e o `worktree finish` passa a acusar "fora do escopo". Em várias tasks o subagent teve de restaurar o arquivo manualmente.
3. **Template desatualizado** — `scripts/harness/templates/project/web/packages/api-client/src/index.ts` continua com a assinatura antiga do cliente (sem `timeoutMs` por chamada); projetos novos gerados pelo harness nasceriam sem a correção da task 44.

## O que criar:
- `redact.js` → `scanSecrets` ignora arquivos que o git ignora. Montar uma vez, no início do scan, o conjunto de caminhos relevantes via `git ls-files -c -o --exclude-standard` (versionados + não ignorados) e pular o que não estiver nele. Sem repositório git (ou git indisponível), manter o comportamento atual (varrer tudo) como fallback. `scanSecrets` só é usado pelo gate em `gates.js:154`, então não há outro efeito.
- `pipeline.js` e `worktree.js` → tratar `next-env.d.ts` como arquivo gerado nas validações de escopo (mesma lista que já isenta `context/`, `tasks/`, `.worktrees/`, `.tmp/`): ele pode ser reescrito pelo build sem reprovar o merge.
- `templates/.../api-client/src/index.ts` → sincronizar com a versão real de `packages/api-client/src/index.ts` (timeout por chamada, `ApiRequestOptions`), mantendo o cabeçalho/comentários do template.
- Testes:
  - `redact.test.js`: arquivo ignorado (`.env` com chave falsa) **não** gera finding; arquivo não ignorado com o mesmo padrão **gera**; repo sem git mantém o comportamento antigo.
  - `worktree.test.js`: build que reescreve `next-env.d.ts` não reprova o finish.
  - `templates.test.js`: o cliente do template exporta a opção de timeout por chamada (comparar com o real ou checar a assinatura).

## Especificação:
- Não mudar o conjunto de padrões de segredo (`lineHasSecret`) — só o que é varrido.
- O gate precisa continuar reprovando segredo em arquivo versionado ou em arquivo novo não ignorado (ex.: chave colada num `.ts`).
- `git ls-files` deve rodar com `execFileSync` (sem shell) e falhar em silêncio (fallback para scan completo).
- Não alterar o comportamento de `worktree start/finish` além da isenção do arquivo gerado.
- Sem dependência nova.

## Critério de conclusão:
- [ ] `harness finish` passa com um `.env` contendo chave no diretório (e ainda reprova segredo em arquivo versionado)
- [ ] `next-env.d.ts` reescrito pelo build não aparece como "fora do escopo"
- [ ] Template do `api-client` tem a mesma assinatura do pacote real
- [ ] `node --test "scripts/harness/tests/*.test.js"` passando
## Ao terminar: `pnpm harness finish 47-harness-gate-secrets-e-template-do-api-client.md`
## Complexidade: média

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
- tasks/done/46-hotfix-agente-espera-stdin-eternamente.md
- tasks/queue/47-harness-gate-secrets-e-template-do-api-client.md
