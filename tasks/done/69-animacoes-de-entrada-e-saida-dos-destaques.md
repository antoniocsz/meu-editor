# Task: animacoes de entrada e saida dos destaques
## Agente: `backend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/overlay-motion.ts`
- `apps/api/src/modules/render/overlay-motion.spec.ts`
- `packages/contracts/src/video.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/filters.spec.ts`
- `apps/web/src/components/timeline/preview-player.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `68-batidas-da-musica-na-linha-do-tempo.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: backend.md + codegen.md
## O que já existe:
- Destaques (texto com posição topo/meio/base) aparecem e somem secos, no player e no MP4.
## O que criar:
- Modelos de animação por destaque: Nenhuma, Surgir (fade), Subir, Pop. Regras de motion:
  entrada ~300 ms com ease-out, saída mais curta (~200 ms) com ease-in, deslocamento pequeno
  (4% da altura), escala a partir de 80% com leve passagem (back-out), nunca linear.
- Uma única definição das curvas em `@saas/contracts`: função para o player e expressões do
  FFmpeg (`drawtext` com `alpha`, `y` e `fontsize` por quadro) geradas da mesma fórmula.
- Geometria do destaque proporcional ao quadro, igual no player e no MP4.
- Inspetor: escolha da animação; destaques novos já entram com "Subir".
## Critério de conclusão:
- [x] Curvas da função e das expressões do FFmpeg batem (teste)
- [x] Animação no player e no MP4 renderizado
- [x] Dados antigos sem animação continuam iguais
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 69`
## Complexidade: média

## Baseline (git)
- tasks/queue/69-animacoes-de-entrada-e-saida-dos-destaques.md
