# Task: dinâmica entre os avatares
## Agente: `fullstack`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/avatar-motion.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/lipsync.ts`
- `packages/contracts/src/narration.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/captions-ass.ts`
- `apps/api/src/modules/render/avatar-motion.spec.ts`
- `apps/api/src/modules/render/avatar-render.spec.ts`
- `apps/web/src/components/timeline/talking-avatar.tsx`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/src/components/timeline/narration-panel.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `76-varios-avatares-conversando-no-mesmo-video.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + frontend.md + codegen.md
## O que já existe:
- Vários avatares no mesmo vídeo (task 76), cada um no seu canto, parados; só a boca mexe. As
  legendas ficam embaixo e cobrem o rosto dos avatares de baixo.
## O que criar:
- Quem fala em destaque: tamanho cheio, na frente e com cor viva; quem ouve recua (90%) e fica um
  pouco apagado. Troca suave (~0,25 s), pulinho no começo de cada fala e balanço leve ao falar.
  Curvas uma vez só (expressões do FFmpeg + mesmas contas no player), como os destaques.
- Liga sozinha com dois ou mais avatares na tela; dá para desligar por vídeo.
- "Espelhar" por avatar (desenho virado para um lado passa a olhar para o outro).
- Legendas sobem acima da cabeça dos avatares de baixo (prévia e MP4).
- Filtro do FFmpeg em arquivo (`-filter_complex_script`): não estoura a linha de comando.
## Critério de conclusão:
- [x] Testes: player e FFmpeg com a mesma curva, falas coladas viram um trecho, filtro sem
      dinâmica igual ao de antes, espelho/tamanho/frente/legenda no filtro, render com quem ouve
      menor (pixel no canto da caixa)
- [x] No app: Tonho e Miih de lado, a Miih espelhada; prévia e MP4 com quem fala na frente e
      maior e a legenda acima das cabeças
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 77`
## Complexidade: média

## Baseline (git)
- apps/api/src/modules/render/avatar-render.spec.ts
- apps/api/src/modules/render/captions-ass.ts
- apps/api/src/modules/render/renderer.ts
- apps/web/src/components/timeline/narration-panel.tsx
- apps/web/src/components/timeline/preview-player.tsx
- apps/web/src/components/timeline/talking-avatar.tsx
- packages/contracts/src/index.ts
- packages/contracts/src/lipsync.ts
- packages/contracts/src/narration.ts
- .claude/launch.json
- apps/api/src/modules/render/avatar-motion.spec.ts
- falas.tsv
- packages/contracts/src/avatar-motion.ts
- tasks/queue/77-dinamica-entre-os-avatares.md
