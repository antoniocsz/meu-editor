# Task: atalhos e busca rápida
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/components/command-palette.tsx`
- `apps/web/src/components/app-shell.tsx`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/assets/page.tsx`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
## Depende de: [x] `61-roteiro-com-versao-recente-primeiro.md`
## Contexto para ler: context/features/app-desktop/ux-review.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Achado 13: só Ctrl+S existe (thumbnail e vídeo). Edições já tem busca e filtro de status;
  Biblioteca não tem busca nem filtro por tipo.
## O que criar:
- Ctrl+K (⌘K): busca rápida em diálogo — edições (por título) e ações (Nova edição, Biblioteca,
  Assistentes, Configurações); setas + Enter; lista de atalhos no rodapé. Botão "Buscar" na
  barra lateral mostra o atalho.
- Ctrl+N (⌘N): vai para Edições e foca o campo "Nova edição".
- Biblioteca: busca por nome/tag e filtro por tipo (Todos, Imagens, Vídeos, Áudio, Documentos)
  com contagem; sem resultado → "Limpar filtros".
## Especificação:
- Sem mudança de API ou contratos. Atalhos ignorados com Shift/Alt.
## Critério de conclusão:
- [x] Ctrl+K abre a busca rápida e Enter navega
- [x] Ctrl+N leva ao campo de nova edição
- [x] Biblioteca filtra por busca e tipo
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 62`
## Complexidade: média

## Baseline (git)
- tasks/queue/62-atalhos-e-busca-rapida.md
