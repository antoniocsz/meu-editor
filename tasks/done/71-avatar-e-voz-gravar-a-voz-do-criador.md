# Task: avatar e voz: gravar a voz do criador
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/avatars.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/storage/db.ts`
- `apps/api/src/storage/migrations.spec.ts`
- `apps/api/src/modules/avatars/repository.ts`
- `apps/api/src/modules/avatars/voice.ts`
- `apps/api/src/modules/avatars/routes.ts`
- `apps/api/src/modules/avatars/routes.spec.ts`
- `apps/api/src/server.ts`
- `apps/desktop/src/main.ts`
- `apps/web/src/components/avatars/voice-recorder.tsx`
- `apps/web/src/app/avatares/page.tsx`
- `apps/web/src/components/app-shell.tsx`
- `apps/web/src/components/command-palette.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `70-midia-livre-do-openverse-na-biblioteca.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + codegen.md
## O que já existe:
- Biblioteca de arquivos (upload com tipo validado pelos bytes), FFmpeg embutido, app desktop
  que hoje recusa todo pedido de câmera/microfone.
## O que criar:
- Avatar reutilizável: nome, imagem (da Biblioteca) e amostras da voz do criador
  (migração v5: `avatars` + `avatar_voice_samples`, com FK; apagar o arquivo na Biblioteca tira
  a amostra do avatar; apagar o avatar não apaga as gravações).
- `POST /api/avatars/:id/voice-samples`: recebe a gravação (webm/ogg/wav/mp3…), valida o tipo
  pelos bytes, converte com FFmpeg para WAV mono 44,1 kHz, recusa gravação curta demais
  (< 3 s), longa demais (> 5 min) ou quase sem som, e guarda como áudio na Biblioteca.
- Página "Avatares": criar/renomear/remover avatar, escolher imagem, gravar a voz no microfone
  (escolha do microfone, medidor de nível, tempo, ouvir antes de salvar), textos para ler em voz
  alta, enviar arquivo de áudio pronto, lista das amostras e total gravado (meta: 1 minuto).
- App desktop libera só o microfone (sem câmera) e só para a página do próprio editor.
## Critério de conclusão:
- [x] Rotas com testes: criar/editar/remover, amostra convertida para WAV, recusa de tipo,
      duração e silêncio, imagem precisa ser imagem
- [x] Gravação real no app vira amostra que toca
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 71`
## Complexidade: média

## Baseline (git)
- tasks/queue/71-avatar-e-voz-gravar-a-voz-do-criador.md
