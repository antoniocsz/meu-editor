# Task: legenda palavra a palavra
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/video.ts`
- `packages/contracts/src/captions.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/modules/video/repository.ts`
- `apps/api/src/modules/video/routes.spec.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/captions-ass.ts`
- `apps/api/src/modules/render/captions-ass.spec.ts`
- `apps/api/src/modules/render/filters.spec.ts`
- `apps/api/src/modules/render/cleanup.spec.ts`
- `apps/api/src/modules/transcription/captions.ts`
- `apps/api/src/modules/transcription/captions.spec.ts`
- `apps/web/src/components/timeline/caption-style.tsx`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/src/components/timeline/auto-captions.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `66-legendas-automaticas-do-video.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + codegen.md
## O que já existe:
- Legendas automáticas (task 66) devolvem o tempo de cada palavra; o render desenha legendas com
  `drawtext` (texto branco em caixa preta).
## O que criar:
- Estilo das legendas por vídeo (`captionStyle`): `box` (atual), `highlight` (frase inteira com a
  palavra falada colorida, estilo Reels) e `word` (uma palavra por vez, grande). Cor do destaque.
- Legendas guardam as palavras com tempo (`words`, opcional). Legenda sem palavras (manual ou
  editada) distribui o tempo pelo tamanho das palavras — o destaque funciona em qualquer legenda.
- Render: `highlight`/`word` geram um arquivo ASS (libass) com um evento por palavra; `box`
  continua no `drawtext`.
- Player e editor mostram o mesmo estilo; escolha no inspetor da legenda e no painel "Gerar legendas".
## Especificação:
- `captionWords(caption)` em `@saas/contracts`, usado pelo player e pelo render: com `words` do
  mesmo número de palavras do texto, reescala os tempos para `[start, end]`; senão, distribui.
- Projetos antigos continuam em `box`.
## Critério de conclusão:
- [x] Render MP4 com a palavra falada destacada
- [x] Player mostra o mesmo estilo
- [x] Testes de `captionWords`, do ASS e da persistência do estilo
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 67`
## Complexidade: média

## Baseline (git)
- tasks/queue/67-legenda-palavra-a-palavra.md
