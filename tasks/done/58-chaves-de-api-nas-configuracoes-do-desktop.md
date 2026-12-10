# Task: chaves de api nas configuracoes do desktop
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/desktop/src/main.ts`
- `apps/desktop/src/secrets.ts`
- `apps/desktop/src/preload.cts`
- `apps/web/src/lib/desktop.ts`
- `apps/web/src/app/configuracoes/page.tsx`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
- `context/project/runbook.md`
## Depende de: [x] `57-editor-de-video-v2.md`
## Contexto para ler: context/project/adr/ADR-006-desktop-electron.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- App Electron sobe API e web como processos filhos (`apps/desktop/src/main.ts`), janela com sandbox e sem preload.
- Configurações (`/configuracoes`) só leitura: manda definir variável de ambiente e reiniciar a API (achado 5 da revisão).
## O que criar:
- `secrets.ts`: chaves OPENAI_API_KEY e OPENROUTER_API_KEY guardadas com `safeStorage` (criptografia do sistema) em `userData/secrets.json`; passadas como env à API ao iniciar.
- IPC `desktop:secrets:*` (status sem expor valores, salvar/remover) só aceito de páginas do próprio app; salvar reinicia a API na mesma porta.
- `preload.cts` (CommonJS, compatível com sandbox) expõe `window.meuEditorDesktop.secrets`.
- Configurações: no desktop, campos de senha por serviço com "Salvar e reiniciar"/"Remover" e estado configurada/não configurada; fora do desktop, instruções do `.env`. Linguagem sem jargão ("Serviços de imagem").
## Especificação:
- O valor de uma chave nunca volta ao renderer: só existe/não existe.
- Sem `safeStorage` disponível, recusar com mensagem clara (não gravar em texto puro).
## Critério de conclusão:
- [x] Salvar chave no desktop reinicia a API e o serviço aparece disponível
- [x] Remover chave reinicia a API e o serviço volta a indisponível
- [x] Arquivo de chaves não contém o valor em texto puro
- [x] Fora do desktop a tela mostra as instruções do `.env`
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 58-chaves-de-api-nas-configuracoes-do-desktop.md`
## Complexidade: média

## Baseline (git)
- tasks/queue/58-chaves-de-api-nas-configuracoes-do-desktop.md
