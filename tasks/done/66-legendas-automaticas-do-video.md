# Task: legendas automaticas do video
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/transcription.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/modules/transcription/captions.ts`
- `apps/api/src/modules/transcription/captions.spec.ts`
- `apps/api/src/modules/transcription/audio.ts`
- `apps/api/src/modules/transcription/providers.ts`
- `apps/api/src/modules/transcription/local-engine.ts`
- `apps/api/src/modules/transcription/routes.ts`
- `apps/api/src/modules/transcription/routes.spec.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/server.ts`
- `apps/web/src/components/timeline/auto-captions.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `README.md`
- `context/project/runbook.md`
- `context/modules/studio/status.md`
## Depende de: [x] `65-importar-dados-no-app-desktop.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + codegen.md
## O que já existe:
- Timeline de vídeo com clipes (trims), legendas e destaques; render com FFmpeg (`ffmpeg-static`).
- Chave da OpenAI disponível como `OPENAI_API_KEY` (env ou cofre do app desktop).
## O que criar:
- "Gerar legendas" no editor de vídeo: transcreve o áudio dos clipes na ordem da timeline e
  preenche a faixa de legendas em blocos curtos (tempo do vídeo final), com Desfazer. Não salva
  sozinho: a timeline fica com alterações não salvas.
- Dois motores:
  - `openai`: `whisper-1` com tempo por palavra (`timestamp_granularities[]=word`).
  - `local`: whisper.cpp (CPU) — executável e modelo baixados sob demanda, a pedido do usuário,
    para `DATA_DIR/whisper`, de fontes oficiais com versão e SHA-256 fixos. Áudio não sai da máquina.
## Especificação:
- `GET /api/transcription/providers` — disponibilidade; para `local`, estado da instalação
  (`missing | downloading | ready | error`, progresso).
- `POST /api/transcription/local/install` — inicia o download (idempotente).
- `POST /api/contents/:contentId/video/transcribe` `{ provider, language? }` — usa a timeline
  salva; responde `{ captions, words, durationSeconds }`.
- Blocos: até ~32 caracteres e 3 s, quebra em pontuação final ou pausa > 0,6 s.
## Critério de conclusão:
- [x] Botão gera legendas com tempos alinhados à timeline (trims e ordem dos clipes)
- [ ] Motor OpenAI e motor local, com download sob demanda e hash conferido (motor local testado com fala real usando o modelo `base` via `WHISPER_CPP_MODEL`; download pelo botão testado só com servidor simulado; OpenAI sem teste real — não há chave salva)
- [x] Testes do agrupamento em blocos e das rotas
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 66`
## Complexidade: alta

## Baseline (git)
- tasks/queue/66-legendas-automaticas-do-video.md
