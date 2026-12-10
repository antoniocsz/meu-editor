# Task: roteiro com versão recente primeiro
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P2
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/contents/[id]/page.tsx`
- `context/modules/studio/status.md`
- `context/features/app-desktop/ux-review.md`
## Depende de: [x] `60-linguagem-e-motivos-na-interface.md`
## Contexto para ler: context/features/app-desktop/ux-review.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Achado 6: o formulário de nova versão fica sempre aberto e vazio acima das versões. A API já
  devolve as versões da mais recente para a mais antiga; o painel de execuções já mostra só 3.
## O que criar:
- "Nova versão" vira botão no cabeçalho do card Roteiro: duplica a versão mais recente e abre a
  cópia já em edição.
- Sem versões: formulário "Primeira versão" (o único caso com formulário vazio).
- Versão mais recente aberta; as anteriores dentro de "Versões anteriores (N)", recolhidas.
## Especificação:
- Sem mudança de API ou contratos.
## Critério de conclusão:
- [x] Formulário vazio só aparece quando não há versão
- [x] "Nova versão" duplica a atual e abre em edição
- [x] Versões anteriores recolhidas
- [x] Typecheck passando
- [x] Lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 61`
## Complexidade: baixa

## Baseline (git)
- tasks/queue/61-roteiro-com-versao-recente-primeiro.md
