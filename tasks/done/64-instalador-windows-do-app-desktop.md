# Task: instalador Windows do app desktop
## Agente: `infra`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/desktop/package.json`
- `apps/desktop/electron-builder.yml`
- `apps/desktop/scripts/stage.mjs`
- `apps/desktop/build/icon.ico`
- `apps/desktop/build/icon.png`
- `apps/desktop/src/main.ts`
- `apps/web/next.config.ts`
- `apps/web/src/app/api/[...path]/route.ts`
- `package.json`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`
- `.gitignore`
- `README.md`
- `context/project/adr/ADR-006-desktop-electron.md`
- `context/project/runbook.md`
- `context/modules/studio/status.md`
## Depende de: [x] `63-menos-icones-de-ajuda-nos-campos.md`
## Contexto para ler: context/project/adr/ADR-006-desktop-electron.md
## Skills a carregar: infra.md + codegen.md
## O que já existe:
- `apps/desktop` roda a partir do repositório (`tsx` para a API, `next start` para a web).
- O destino do rewrite `/api/*` fica gravado no build (porta 3000), mas o desktop usa porta livre.
## O que criar:
- Proxy `/api/*` como route handler que lê `API_URL` em tempo de execução (substitui o rewrite;
  streaming de upload, Range de vídeo e chamadas longas sem timeout).
- Next `output: 'standalone'`; API empacotada com esbuild em um arquivo; FFmpeg/FFprobe só win32-x64.
- `scripts/stage.mjs` monta `apps/desktop/stage/{web,api,project}`; `electron-builder` gera NSIS
  por usuário (atalho no menu Iniciar e na área de trabalho, pasta escolhível).
- `main.ts` empacotado: caminhos em `resources/`, `DATA_DIR` em `userData/data`, sempre produção.
- `pnpm desktop:dist` gera `apps/desktop/release/Meu Editor Setup <versão>.exe`.
## Especificação:
- Sem mudança de API ou contratos. Modo repositório (`pnpm desktop`) continua igual.
## Critério de conclusão:
- [x] Instalador gerado por `pnpm desktop:dist`
- [x] App instalado abre, lista edições, envia arquivo e toca vídeo (Range) sem o repositório
- [x] `pnpm dev` e `pnpm desktop` seguem funcionando com o proxy
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 64`
## Complexidade: alta

## Baseline (git)
- tasks/queue/64-instalador-windows-do-app-desktop.md
