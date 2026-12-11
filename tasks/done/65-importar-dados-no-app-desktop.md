# Task: importar dados no app desktop
## Agente: `infra`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/desktop/src/data-import.ts`
- `apps/desktop/src/main.ts`
- `README.md`
- `context/project/runbook.md`
- `context/modules/studio/status.md`
## Depende de: [x] `64-instalador-windows-do-app-desktop.md`
## Contexto para ler: context/project/adr/ADR-006-desktop-electron.md
## Skills a carregar: infra.md + codegen.md
## O que já existe:
- O app instalado guarda dados em `%APPDATA%/@saas/app-desktop/data` e começa vazio; as edições
  do repositório ficam em `apps/api/data`.
- Assets guardam nome de arquivo relativo; `render_jobs.output_path` guarda caminho absoluto.
## O que criar:
- Menu Arquivo › "Importar dados de outra pasta…": escolhe a pasta com `meu-editor.db`, confirma,
  para a API, move os dados atuais para `data-backup-<data-hora>`, copia o banco com
  `VACUUM INTO` (origem aberta só para leitura) e as pastas (assets, exports), corrige o prefixo de
  `render_jobs.output_path`, sobe a API e recarrega a janela.
- Falha no meio: apaga a cópia parcial, devolve o backup e sobe a API de novo.
## Especificação:
- Sem mudança de API ou contratos. A pasta de origem nunca é alterada.
## Critério de conclusão:
- [x] Importar traz edições, arquivos e renders da pasta escolhida
- [x] Dados anteriores ficam num backup
- [x] Pasta de origem intacta
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 65`
## Complexidade: média

## Baseline (git)
- tasks/queue/65-importar-dados-no-app-desktop.md
