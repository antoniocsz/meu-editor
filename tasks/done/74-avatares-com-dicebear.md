# Task: avatares com dicebear
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/avatar-styles.ts`
- `packages/contracts/src/openverse.ts`
- `packages/contracts/src/index.ts`
- `apps/api/src/modules/assets/routes.ts`
- `apps/api/src/modules/render/renderer.ts`
- `apps/api/src/modules/lipsync/lipsync.spec.ts`
- `apps/web/package.json`
- `pnpm-lock.yaml`
- `apps/web/src/components/avatars/dicebear.ts`
- `apps/web/src/components/avatars/puppet.ts`
- `apps/web/src/components/avatars/mouths-card.tsx`
- `README.md`
- `context/modules/studio/status.md`
## Depende de: [x] `73-bonequinho-2d-falando-nos-videos.md`
## Contexto para ler: context/modules/studio/status.md
## Skills a carregar: frontend.md + codegen.md
## O que já existe:
- Bocas do avatar (bonequinho pronto ou imagem por boca), avatar falando na prévia e no MP4.
## O que criar:
- Aba "Estilos do DiceBear" no card Bocas: 7 estilos com bocas suficientes para falar (Lorelei,
  Adventurer, Notionists, Micah, Avataaars, Toon Head, Personas), galeria de 8 personagens,
  "Sortear outros", prévia falando e "Usar este personagem" (9 PNGs 512×512 transparentes).
- `AVATAR_STYLES`: boca de cada estilo para cada formato do Rhubarb (escolhida olhando as
  variações), licença e autor; tira barba/mão que cobrem a boca.
- Crédito do estilo nas imagens (`credit=dicebear:<estilo>` no upload; o servidor monta a partir da
  tabela, recusa outro valor) e uma vez nos créditos do pacote quando o avatar aparece no vídeo.
## Critério de conclusão:
- [x] Testes: crédito do estilo no upload, crédito desconhecido recusado, crédito do avatar uma vez
      nos créditos do vídeo e nenhum com o avatar escondido
- [x] Personagem DiceBear criado no app fala na prévia e no MP4, com o crédito no pacote
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 74`
## Complexidade: média

## Baseline (git)
- apps/api/src/modules/assets/routes.ts
- apps/api/src/modules/lipsync/lipsync.spec.ts
- apps/api/src/modules/render/renderer.ts
- apps/web/package.json
- apps/web/src/components/avatars/mouths-card.tsx
- apps/web/src/components/avatars/puppet.ts
- packages/contracts/src/index.ts
- packages/contracts/src/openverse.ts
- pnpm-lock.yaml
- apps/web/src/components/avatars/dicebear.ts
- packages/contracts/src/avatar-styles.ts
- tasks/queue/74-avatares-com-dicebear.md
