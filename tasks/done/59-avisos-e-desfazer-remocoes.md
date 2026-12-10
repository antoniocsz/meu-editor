# Task: avisos e desfazer remocoes
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/components/toast.tsx`
- `apps/web/src/lib/use-undoable-delete.ts`
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/contents/[id]/page.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/app/assets/page.tsx`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
## Depende de: [x] `58-chaves-de-api-nas-configuracoes-do-desktop.md`
## Contexto para ler: context/features/app-desktop/ux-review.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Remoções com `window.confirm` e exclusão definitiva (achado 12); Roteiro sem estado de carregamento nem confirmação nas ações (achado 7).
## O que criar:
- `components/toast.tsx`: avisos flutuantes globais (aria-live), com ação opcional e fechamento automático.
- `lib/use-undoable-delete.ts`: some da lista na hora, aviso "… removida · Desfazer"; a exclusão só vai para a API depois de alguns segundos (ou ao sair da página, com keepalive).
- Desfazer em cena (Roteiro), variação (thumbnail) e item da Biblioteca; confirm mantido só para edição inteira e versão de roteiro (apagam em cascata).
- Roteiro: botões com carregamento e aviso de sucesso ("Versão 3 criada", "Cena adicionada"), setas de ordem bloqueadas enquanto salva; rótulos com inicial maiúscula.
## Especificação:
- Sem mudança de API: a exclusão continua sendo o DELETE atual, só que adiado.
## Critério de conclusão:
- [x] Remover cena/variação/item mostra aviso com Desfazer; desfazer devolve o item sem chamar a API
- [x] Sem desfazer, o item é apagado na API após o prazo
- [x] Ações do Roteiro mostram carregamento e aviso de sucesso
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 59-avisos-e-desfazer-remocoes.md`
## Complexidade: média

## Baseline (git)
- tasks/queue/59-avisos-e-desfazer-remocoes.md
