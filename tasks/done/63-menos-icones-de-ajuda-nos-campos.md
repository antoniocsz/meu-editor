# Task: menos ícones de ajuda nos campos
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P3
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/components/field-hint.tsx`
- `apps/web/src/components/ui/field.tsx`
- `apps/web/src/components/create-wizard.tsx`
- `apps/web/src/app/agentes/page.tsx`
- `apps/web/src/app/assets/page.tsx`
- `apps/web/src/app/contents/[id]/agent-panel.tsx`
- `apps/web/src/app/contents/[id]/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
## Depende de: [x] `62-atalhos-e-busca-rapida.md`
## Contexto para ler: context/features/app-desktop/ux-review.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Achado 15: 60 labels com ícone (i), 24 só na thumbnail; em telas densas vira ruído.
## O que criar:
- `hint` opcional em `FieldLabel` e `Field`.
- (i) só onde o termo ou a regra não é óbvia (Hook, CTA, escala de volume, corte do vídeo
  original, prompt em inglês, peso fixo de fontes, serviço de imagem, tags…); campos
  autoexplicativos ficam só com o label.
## Especificação:
- Sem mudança de API ou contratos.
## Critério de conclusão:
- [x] `hint` opcional
- [x] Menos da metade dos (i) originais
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 63`
## Complexidade: baixa

## Baseline (git)
- tasks/queue/63-menos-icones-de-ajuda-nos-campos.md
