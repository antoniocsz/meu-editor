# Task: vários avatares conversando no mesmo vídeo
## Agente: `fullstack`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/narration.ts`
- `packages/contracts/src/lipsync.ts`
- `packages/contracts/src/video.ts`
- `apps/api/src/modules/video/repository.ts`
- `apps/api/src/modules/video/routes.spec.ts`
- `apps/api/src/modules/avatars/speech.routes.ts`
- `apps/api/src/modules/avatars/speech.routes.spec.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/avatar-render.spec.ts`
- `apps/web/src/components/timeline/narration-panel.tsx`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/src/components/timeline/talking-avatar.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `75-falas-do-avatar-pelo-openrouter.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + frontend.md + codegen.md
## O que já existe:
- A narração do vídeo tem um único `avatarId`: todas as falas saem com a voz dele e um só boneco
  aparece falando (`display`: posição e tamanho). Voz por avatar: ElevenLabs ou OpenRouter (clone).
## O que criar:
- Fala com dono: `NarrationLine.avatarId` opcional (sem ele, vale o avatar da narração; vídeos
  antigos continuam iguais). "Gerar" usa a voz do avatar de cada fala.
- Vários avatares na tela: exibição por avatar (posição e tamanho; ex.: um à esquerda, outro à
  direita). Só mexe a boca de quem está falando; os outros ficam parados, piscando. Player e
  render iguais.
- Painel de falas: escolher o avatar de cada fala, e colar roteiro em diálogo ("Tonho: …" /
  "Miih: …") separando as falas e escolhendo o avatar pelo nome.
- Falas de avatares diferentes em sequência não se sobrepõem (mesma pausa entre falas).
## Critério de conclusão:
- [x] Testes: narração antiga (sem avatar por fala) inalterada, fala com avatar próprio gera com a
      voz dele, diálogo colado vira falas com o avatar certo, render com dois avatares (só um com a
      boca mexendo por vez)
- [x] No app: vídeo com Tonho e Miih conversando, cada um num canto, prévia e render conferidos
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 76`
## Complexidade: média

## Baseline (git)
- apps/web/next-env.d.ts
- .claude/launch.json
- falas.tsv
