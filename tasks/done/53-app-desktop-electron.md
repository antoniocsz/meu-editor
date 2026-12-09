# Task: app desktop com Electron + revisão de UI/UX
## Agente: `frontend`
## Módulo: `studio`
## Prioridade: P1
## Tipo: feat
## Escopo (arquivos que esta task vai tocar):
- `apps/desktop/**`
- `package.json`
- `pnpm-workspace.yaml`
- `pnpm-lock.yaml`
- `README.md`
- `context/project/stack.md`
- `context/project/runbook.md`
- `context/project/adr/ADR-006-desktop-electron.md`
- `context/features/app-desktop/ux-review.md`
## Critério de conclusão
- `pnpm desktop` abre uma janela com a interface e os dados existentes.
- Fechar a janela encerra API e web (sem processos órfãos).
- Revisão de UI/UX com as heurísticas de Nielsen registrada em `context/features/app-desktop/ux-review.md`.

## Checklist
- [x] `apps/desktop`: processo principal sobe API e web com o Node do Electron em portas livres
- [x] Tela de abertura com status e diálogo de erro com log (tentar de novo / abrir logs / sair)
- [x] Janela endurecida (sandbox, contextIsolation, links externos no navegador, permissões negadas)
- [x] Instância única, posição/tamanho da janela lembrados, menu em português
- [x] Aviso de alterações não salvas (`will-prevent-unload`) e encerramento só em `will-quit`
- [x] ADR-006, stack, runbook e README atualizados
- [x] Revisão de UI/UX (17 achados priorizados)
- [ ] Instalador (electron-builder + Next standalone) — task futura
