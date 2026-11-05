# render — Contexto

Módulo do estúdio responsável por transformar a timeline de um conteúdo em um MP4 exportado.

## Responsabilidades

- Persistir `render_jobs` (`queued → running → done | error`) e recuperar jobs interrompidos no boot.
- Executar FFmpeg com fila de concorrência limitada, timeout e cancelamento (kill da árvore de processos).
- Normalizar clipes heterogêneos (`fps`, `timebase`, `yuv420p`), aplicar volume por clipe e mixar a faixa externa.
- Gerar o pacote JSON do export e limpar temporários/exports órfãos.

## Fronteiras

- Lê o projeto via módulo `video` e arquivos via `assets`; não possui UI nem regras de negócio de conteúdo.
- Contrato público em `@saas/contracts` (`RenderJob`, `RenderFormat`, `RenderInput`).
- Rotas: `POST /api/contents/:contentId/render`, `GET /api/render-jobs[/:id]`, `GET /api/render-jobs/:id/file`, `GET /api/render-jobs/:id/package`.

## Decisões

- Fila em memória com estado persistido no SQLite; jobs abertos no boot viram `error` explícito.
- `ffmpeg-static` e `ffprobe-static` locais; sem shell (`spawn` com array de argumentos).
- Export em `data/exports/<contentId>/<jobId>.mp4` + `.json`.
