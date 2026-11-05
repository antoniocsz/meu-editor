# Task: P1 — Metadados reais de asset (dimensões/duração)
## Agente: `backend`
## Módulo: `assets`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: feat
## Escopo:
- `apps/api/src/modules/assets/routes.ts`
- `apps/api/src/modules/assets/repository.ts`
- `apps/api/src/modules/assets/metadata.ts`
- `apps/api/src/modules/assets/routes.spec.ts`
- `apps/api/src/modules/assets/metadata.spec.ts`
- `pnpm-lock.yaml`
- `apps/api/package.json`
## Depende de: [ ] 16-p1-audio-e-normalizacao.md
## O que criar:
- No upload, extrair dimensões de imagem (`sharp`/`image-size`) e duração/dimensões de vídeo/áudio (`ffprobe-static` ou ffmpeg-static).
- Persistir `width`, `height`, `durationSeconds`; falha de metadados não bloqueia o upload.
- Usar esses dados nos clipes da timeline (fim padrão = duração real).
## Critério de conclusão:
- [ ] asset de vídeo criado com duração real
- [ ] asset de imagem com largura/altura
- [ ] clipe novo usa duração real (fallback seguro)
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 17 --handoff "<resumo>"`
