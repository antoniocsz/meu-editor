# Task: falas do avatar pelo openrouter
## Agente: `fullstack`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/speech.ts`
- `packages/contracts/src/avatars.ts`
- `packages/contracts/src/narration.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/storage/db.ts`
- `apps/api/src/storage/migrations.spec.ts`
- `apps/api/src/modules/avatars/repository.ts`
- `apps/api/src/modules/avatars/routes.ts`
- `apps/api/src/modules/avatars/openrouter-speech.ts`
- `apps/api/src/modules/avatars/speech.routes.ts`
- `apps/api/src/modules/avatars/openrouter-speech.spec.ts`
- `apps/web/src/components/avatars/voice-provider-card.tsx`
- `apps/web/src/app/avatares/page.tsx`
- `apps/web/src/components/timeline/narration-panel.tsx`
- `apps/web/src/app/configuracoes/page.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `74-avatares-com-dicebear.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + frontend.md + codegen.md
## O que já existe:
- Avatar com gravações da voz; falas do roteiro geradas só pela ElevenLabs (clonagem guardada na
  conta, plano pago). `OPENROUTER_API_KEY` já existe em Configurações (usada para imagens).
## O que criar:
- Serviço de fala por avatar (`voice`: ElevenLabs ou OpenRouter, modelo e voz), migração v8.
- OpenRouter (`POST /api/v1/audio/speech`): clonagem sem guardar nada na conta — as gravações do
  avatar viram um trecho de referência (`input_references`) mandado em cada fala — ou uma voz pronta
  do modelo. Catálogo de `GET /api/v1/audio/speech/models` com cache, modelos recomendados para
  português primeiro, vozes pt-BR primeiro. MP3 quando o modelo aceita, senão WAV ou PCM 24 kHz.
- Página Avatares: card "Serviço da voz" com serviço, modelo, voz e "Ouvir teste" (não salva).
- Painel de falas: mensagens e bloqueios conforme o serviço escolhido no avatar.
## Critério de conclusão:
- [x] Testes: catálogo (clonagem, vozes pt-BR, formatos), fala clonada manda a referência e salva
      na Biblioteca, voz pronta sem referência, modelo sem voz recusado, PCM vira WAV, erros 401/402,
      migração v8, patch da voz
- [x] No app: escolher OpenRouter, modelo e voz no avatar, salvar e o editor liberar "Gerar" sem
      pedir a chave da ElevenLabs (gerar de verdade fica para um teste com a chave do usuário)
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 75`
## Complexidade: média

## Baseline (git)
- apps/desktop/package.json
- .claude/launch.json
- tasks/queue/75-falas-do-avatar-pelo-openrouter.md
