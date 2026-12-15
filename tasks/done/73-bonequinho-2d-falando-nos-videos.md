# Task: bonequinho 2D falando nos videos
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/lipsync.ts`
- `packages/contracts/src/avatars.ts`
- `packages/contracts/src/narration.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/storage/db.ts`
- `apps/api/src/storage/migrations.spec.ts`
- `apps/api/src/modules/avatars/repository.ts`
- `apps/api/src/modules/avatars/routes.ts`
- `apps/api/src/modules/lipsync/engine.ts`
- `apps/api/src/modules/lipsync/volume.ts`
- `apps/api/src/modules/lipsync/routes.ts`
- `apps/api/src/modules/lipsync/lipsync.spec.ts`
- `apps/api/src/modules/transcription/local-engine.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/avatar-render.spec.ts`
- `apps/api/src/server.ts`
- `apps/web/src/app/avatares/page.tsx`
- `apps/web/src/components/avatars/puppet.ts`
- `apps/web/src/components/avatars/mouths-card.tsx`
- `apps/web/src/components/timeline/narration-panel.tsx`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/src/components/timeline/talking-avatar.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `72-falas-do-roteiro-com-a-voz-do-avatar.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + codegen.md
## O que já existe:
- Avatares com voz gravada, falas na timeline (gravadas ou clonadas), render com as falas.
## O que criar:
- Bocas do avatar: uma imagem por formato do Rhubarb (X, A–H; A–F bastam, as outras caem na
  mais parecida), guardadas no avatar (migração v7). Bonequinho pronto gerado no navegador
  (SVG com cores à escolha → 9 PNGs transparentes) ou envio de imagem por boca.
- Marcas de boca por áudio (`GET /api/assets/:id/mouth-cues`, cache em disco): Rhubarb Lip Sync
  1.14 (MIT, reconhecedor fonético, baixado sob demanda com SHA-256 conferido) e, sem ele ou se
  falhar, pelo volume da voz.
- Falas: "Mostrar o avatar falando no vídeo", posição e tamanho; prévia no player com a boca no
  tempo; render sobrepõe a sequência de bocas (ffconcat) antes de legendas e destaques.
## Critério de conclusão:
- [x] Testes: bocas pelo volume, leitura do Rhubarb, linha do tempo da boca, substituição de
      formato, caixa do avatar, rota com cache e reserva, bocas só de imagens, render com a boca
      trocando no tempo da fala
- [x] Bonequinho criado no app aparece falando na prévia e no MP4
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 73`
## Complexidade: alta

## Baseline (git)
- apps/api/src/modules/avatars/repository.ts
- apps/api/src/modules/avatars/routes.ts
- apps/api/src/modules/render/renderer.ts
- apps/api/src/modules/transcription/local-engine.ts
- apps/api/src/server.ts
- apps/api/src/storage/db.ts
- apps/api/src/storage/migrations.spec.ts
- apps/web/src/app/avatares/page.tsx
- apps/web/src/components/timeline/narration-panel.tsx
- apps/web/src/components/timeline/preview-player.tsx
- packages/contracts/src/avatars.ts
- packages/contracts/src/index.ts
- packages/contracts/src/narration.ts
- apps/api/src/modules/lipsync/engine.ts
- apps/api/src/modules/lipsync/lipsync.spec.ts
- apps/api/src/modules/lipsync/routes.ts
- apps/api/src/modules/lipsync/volume.ts
- apps/api/src/modules/render/avatar-render.spec.ts
- apps/web/src/components/avatars/mouths-card.tsx
- apps/web/src/components/avatars/puppet.ts
- apps/web/src/components/timeline/talking-avatar.tsx
- packages/contracts/src/lipsync.ts
- tasks/queue/73-bonequinho-2d-falando-nos-videos.md
