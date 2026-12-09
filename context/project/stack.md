# Stack — meu-editor

Decidida no Bloco 6 da context-interview (single-user, local-first).

## Base

- **Linguagem/runtime:** TypeScript + Node.js 22
- **Monorepo:** pnpm workspaces + Turborepo (já gerado pelo perfil `web`)
- **Web:** Next.js (App Router) em `apps/web`
- **API:** Fastify em `apps/api`
- **Contratos:** `packages/contracts` (+ `packages/api-client`)

## Desktop

- **App:** Electron em `apps/desktop` (ADR-006). Casca sobre a web + API: sobe os dois como
  processos filhos com o Node do Electron e abre a janela em `127.0.0.1:<porta livre>`.
- `pnpm desktop` (Next em modo dev) · `pnpm desktop:prod` (faz `next build` e usa `next start`).
- Logs dos serviços: `%APPDATA%/@saas/app-desktop/logs/{api,web}.log` (menu Arquivo → Abrir pasta de logs).

## Dados e mídia

- **Metadados:** SQLite local (`.harness`/data dir do app) — sem blobs no banco.
- **Assets:** filesystem (`data/projects/<id>/assets`) versionado fora do git.
- **Vídeo:** preview leve no browser; **render no servidor com FFmpeg**.
- **Jobs:** fila local persistida (SQLite) para render/geração.

## IA / orquestração

- **Orquestrador:** OpenCode (SDK/server) com skills especialistas do projeto.
- **Modelos:** `opencode-go/glm-5.3-flash` (copy/roteiro/planejamento) e
  `opencode-go/mimo-v2.6-flash` (multimodal/variações).
- **Skills iniciais:** roteirista, diretor de arte, thumbnail designer, estrategista social,
  planejador de campanha.

## Imagem

- Interface de provider plugável (**upload/manual primeiro**).
- Adaptadores previstos: OpenAI Images, Gemini/Imagen, ComfyUI local.
- Canvas de edição/variação no web.

## Export

- Formatos: 9:16, 16:9, 1:1.
- Pacote: vídeo/imagem + legenda/hashtags/metadados por plataforma (export-only).

## Restrições

- Single-user, local-first, sem login/tenancy.
- Sem multi-trilha/NLE no MVP.
- Sem publicação direta nas redes no MVP.
