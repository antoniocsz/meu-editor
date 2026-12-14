# Task: batidas da musica na linha do tempo
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/beats.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/modules/beats/detect.ts`
- `apps/api/src/modules/beats/detect.spec.ts`
- `apps/api/src/modules/beats/routes.ts`
- `apps/api/src/modules/beats/routes.spec.ts`
- `apps/api/src/server.ts`
- `apps/web/src/lib/beats.ts`
- `apps/web/src/components/timeline/timeline-tracks.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `67-legenda-palavra-a-palavra.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + codegen.md
## O que já existe:
- Trilha de áudio por vídeo (`audioAssetId`), tocada a partir do 0 do vídeo.
## O que criar:
- Detecção de batidas em TypeScript (sem Python): FFmpeg decodifica o áudio em mono; fluxo
  espectral (FFT) → envelope de ataques; andamento por autocorrelação; batidas por programação
  dinâmica (Ellis 2007, a mesma ideia do `librosa.beat`). Cache por asset em `DATA_DIR/cache/beats`.
- `GET /api/assets/:id/beats` → `{ assetId, bpm, beats[], durationSeconds }` (só áudio/vídeo).
- Linha do tempo: marcas das batidas na faixa de Áudio e na régua; BPM no rótulo.
- Alinhar: "Começar na batida" (legenda/destaque), "Terminar na batida" (clipe); `[` e `]` levam o
  player à batida anterior/seguinte.
## Critério de conclusão:
- [x] BPM e batidas certos num sinal sintético (±2 BPM, ±30 ms)
- [x] Marcas na linha do tempo e ações de alinhar
- [x] Testes de detecção e da rota
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 68`
## Complexidade: média

## Baseline (git)
- tasks/queue/68-batidas-da-musica-na-linha-do-tempo.md
