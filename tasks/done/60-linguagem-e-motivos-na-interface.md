# Task: linguagem e motivos na interface
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/lib/format.ts`
- `apps/web/src/lib/labels.ts`
- `apps/web/src/lib/api.ts`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/agentes/page.tsx`
- `apps/web/src/app/assets/page.tsx`
- `apps/web/src/app/contents/[id]/page.tsx`
- `apps/web/src/app/contents/[id]/agent-panel.tsx`
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/app/contents/[id]/videos/page.tsx`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
## Depende de: [x] `59-avisos-e-desfazer-remocoes.md`
## Contexto para ler: context/features/app-desktop/ux-review.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Achados 8, 9, 14 e 16 da revisão: botões desabilitados sem motivo, jargão (Provider, skill, ids de modelo, MIME, ok/erro, Overlay), erros crus do servidor, `plural()` copiado em três telas e "1 marcas".
## O que criar:
- `lib/format.ts` com `plural()` único; `lib/labels.ts` com nomes de modelos e status de execução para o usuário.
- `errorMessage()` traduz falhas comuns (sem conexão, tempo esgotado, chave recusada, limite de uso, não encontrado, erro interno) em mensagens que dizem o que fazer.
- Botões principais desabilitados dizem o motivo em texto ao lado (Executar, Gerar imagem, Gerar com este prompt, Refinar).
- Termos: "Serviço de imagem", "Assistente", modelos "Rápido"/"Multimodal" (id técnico só em detalhe), status "Concluída"/"Falhou" com a primeira linha do erro visível, tipo de arquivo legível em vez de MIME, "Escurecer fundo (0–90%)", "Espaçamento entre linhas".
## Especificação:
- Sem mudança de API ou contratos.
## Critério de conclusão:
- [x] Nenhuma tela mostra "Provider", "skill", MIME cru ou "ok/erro"
- [x] Botões principais desabilitados explicam o motivo
- [x] Erros comuns aparecem com orientação
- [x] `plural()` só em `lib/format.ts`
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 60-linguagem-e-motivos-na-interface.md`
## Complexidade: média

## Baseline (git)
- tasks/queue/60-linguagem-e-motivos-na-interface.md
