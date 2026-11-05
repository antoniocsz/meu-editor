# Task: P1 — Áudio dos clipes e normalização do concat
## Agente: `backend`
## Módulo: `render`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: fix
## Escopo:
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/render/filters.spec.ts`
- `apps/api/src/modules/render/ffprobe-static.d.ts`
- `apps/api/package.json`
- `pnpm-lock.yaml`
## Depende de: [ ] 15-p1-fila-render.md
## O que criar:
- Aplicar `clip.volume` e concatenar o áudio de cada clipe (`a=1`), com mixagem da faixa externa quando existir.
- Normalizar `fps`, `format=yuv420p` e `settb=AVTB` antes do `concat` para aceitar clipes heterogêneos.
- Testes unitários do filtro/args gerados (sem executar FFmpeg).
## Critério de conclusão:
- [ ] clipes com áudio geram stream de áudio no render
- [ ] `clip.volume` aparece no filtro
- [ ] filtro normaliza fps/timebase/format
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 16 --handoff "<resumo>"`
