# ADR-006: app desktop com Electron

**Data:** 2026-12-07
**Status:** accepted

## Contexto
O produto é single-user e local-first (ADR-001), mas era aberto como site em `localhost`, com
`pnpm dev` rodando num terminal. O usuário quer um app de desktop.

## Decisão
- Novo pacote `apps/desktop` (Electron 39) é **só uma casca**: não reimplementa nada da web
  nem da API.
- O processo principal escolhe portas livres no loopback, sobe a API (`tsx src/server.ts`) e a
  web (`next dev` ou `next start`) como processos filhos e abre a janela quando os dois respondem.
- Os filhos rodam com o Node embutido no Electron (`ELECTRON_RUN_AS_NODE=1`): o `node:sqlite`
  da API funciona (Node 22.22 no Electron 39) e o app não depende de Node instalado.
- Janela endurecida: `contextIsolation`, `sandbox`, sem `nodeIntegration`, sem preload/IPC;
  navegação fora da origem do app vai para o navegador padrão; permissões do Chromium negadas.
- `DATA_DIR` aponta para `apps/api/data` (o mesmo do `pnpm dev`): os dois modos abrem os
  mesmos projetos.

## Consequências
- `pnpm desktop` substitui o par "terminal + navegador" no uso diário.
- Instalador (task 64, 2026-12-10): `electron-builder` gera NSIS por usuário a partir de
  `apps/desktop/stage` (Next `output: 'standalone'` com dependências achatadas, API empacotada
  com esbuild, FFmpeg/FFprobe só win32-x64, skills `.opencode`). Instalado, `DATA_DIR` fica em
  `userData/data`. O rewrite `/api/*` do next.config virou o route handler
  `apps/web/src/app/api/[...path]/route.ts`, que lê `API_URL` em tempo de execução: o destino de
  um rewrite fica gravado no build e o desktop usa porta livre a cada abertura.
- Segredos continuam no `.env` da raiz (lido pela API); uma tela para editá-los no desktop é
  trabalho futuro.
