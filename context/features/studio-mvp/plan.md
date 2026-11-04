# Plano: studio-mvp

## Abordagem

Camadas: contratos compartilhados → API (domínio + storage + jobs) → Web (estúdio/editor).
IA via OpenCode SDK; mídia em filesystem; vídeo renderizado no servidor com FFmpeg.

## Módulos e arquivos afetados

- `studio` — apps/api/src/modules/studio, apps/web (campanhas/conteúdos)
- `writing` — roteiro/storyboard (api + web)
- `assets` — biblioteca/upload/thumbnail (api + web + storage)
- `video` — timeline/preview (web + contratos)
- `orchestration` — OpenCode SDK, skills e modelos
- `providers` — interface de imagem (manual; stubs OpenAI/Gemini/ComfyUI)
- `render` — FFmpeg/job queue/export

## Ordem de tasks

1. `01-studio-core` (P0) — schema + API CRUD
2. `02-web-shell` (P0) — navegação + listas/CRUD no web
3. `03-script-storyboard` — roteiro + cenas
4. `04-assets-library` — upload/biblioteca
5. `05-thumbnail-canvas` — canvas + export PNG
6. `06-orchestration` — OpenCode + skills + modelos
7. `07-video-timeline` — timeline + preview
8. `08-render-export` — FFmpeg + pacote de export
9. `09-image-providers` — interface + manual + stubs
10. `10-e2e-studio` — fluxo completo

## Riscos

- FFmpeg no Windows: validar binário e paths antes do render.
- OpenCode SDK: contrato de streaming/saída estruturada precisa ser estável.
- Sem provider de imagem: MVP depende de upload/manual até escolher API.
- Assets grandes: política de limpeza/backup desde o início.
