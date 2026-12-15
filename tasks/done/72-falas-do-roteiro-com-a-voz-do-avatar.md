# Task: falas do roteiro com a voz do avatar
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/narration.ts`
- `packages/contracts/src/video.ts`
- `packages/contracts/src/avatars.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/storage/db.ts`
- `apps/api/src/storage/migrations.spec.ts`
- `apps/api/src/modules/avatars/repository.ts`
- `apps/api/src/modules/avatars/elevenlabs.ts`
- `apps/api/src/modules/avatars/speech.routes.ts`
- `apps/api/src/modules/avatars/speech.routes.spec.ts`
- `apps/api/src/modules/video/repository.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/filters.spec.ts`
- `apps/api/src/modules/render/cleanup.spec.ts`
- `apps/api/src/server.ts`
- `apps/desktop/src/secrets.ts`
- `apps/web/src/lib/desktop.ts`
- `apps/web/src/app/configuracoes/page.tsx`
- `apps/web/src/components/avatars/voice-recorder.tsx`
- `apps/web/src/components/timeline/narration-panel.tsx`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/src/components/timeline/timeline-tracks.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `71-avatar-e-voz-gravar-a-voz-do-criador.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + codegen.md
## O que já existe:
- Avatares com amostras da voz (WAV), timeline com clipes/legendas/destaques/trilha, render FFmpeg.
## O que criar:
- `narration` na timeline: avatar, volume e falas (texto, áudio, início, duração, origem).
- Falas com a voz clonada: `POST /api/avatars/:id/speak` clona a voz na ElevenLabs (uma vez;
  de novo quando as amostras mudam, apagando a voz antiga) e gera o MP3, guardado como WAV.
  Chave `ELEVENLABS_API_KEY` em Configurações (desktop) ou `.env`; erros de chave/plano/limite
  explicados. `POST /api/speech/recordings`: fala gravada no microfone vira WAV.
- Editor de vídeo: painel "Falas" (puxar do roteiro — cenas ou texto do roteiro —, gerar,
  gravar, ouvir, gerar todas, colocar em sequência, legendas das falas, volume), faixa "Voz"
  na linha do tempo com inspetor (início, batida, ouvir, tirar), player toca as falas no tempo.
- Render: cada fala entra no seu tempo (`adelay`), soma com clipes e trilha; `apad` + `-shortest`.
## Critério de conclusão:
- [x] Testes: clonagem única e refeita, recusa de chave, gravação vira WAV, timeline valida e
      guarda as falas, filtro do render com as falas
- [x] Fala gravada no app entra na faixa Voz, toca no player e sai no MP4
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 72`
## Complexidade: alta

## Baseline (git)
- apps/api/src/modules/avatars/repository.ts
- apps/api/src/modules/render/cleanup.spec.ts
- apps/api/src/modules/render/filters.spec.ts
- apps/api/src/modules/render/renderer.ts
- apps/api/src/modules/video/repository.ts
- apps/api/src/server.ts
- apps/api/src/storage/db.ts
- apps/api/src/storage/migrations.spec.ts
- apps/desktop/src/secrets.ts
- apps/web/src/app/configuracoes/page.tsx
- apps/web/src/app/contents/[id]/videos/page.tsx
- apps/web/src/components/avatars/voice-recorder.tsx
- apps/web/src/components/timeline/preview-player.tsx
- apps/web/src/components/timeline/timeline-tracks.tsx
- apps/web/src/lib/desktop.ts
- packages/contracts/src/avatars.ts
- packages/contracts/src/index.ts
- packages/contracts/src/video.ts
- apps/api/src/modules/avatars/elevenlabs.ts
- apps/api/src/modules/avatars/speech.routes.spec.ts
- apps/api/src/modules/avatars/speech.routes.ts
- apps/web/src/components/timeline/narration-panel.tsx
- packages/contracts/src/narration.ts
- tasks/queue/72-falas-do-roteiro-com-a-voz-do-avatar.md
