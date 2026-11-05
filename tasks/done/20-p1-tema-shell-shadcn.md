# Task: P1 — Tema shadcn coerente e shell de navegação
## Agente: `frontend`
## Módulo: `studio`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: fix
## Escopo:
- `apps/web/src/app/globals.css`
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/page.tsx`
- `apps/web/src/components/app-shell.tsx`
## Depende de: [ ] 19-p1-gc-arquivos.md
## O que criar:
- Remover CSS legado global (form/input/button/.panel/etc.) que conflita com Tailwind e shadcn; corrigir `--font-sans` autorreferente.
- Tema escuro único baseado nos tokens shadcn (`dark` no html) com contraste AA.
- App shell com navegação visível (Início, Assets), skip link, `main` semântico e foco visível.
- Home: estados vazios com próximo passo, loading com skeleton, erros acionáveis e confirmação de exclusão por nome (sem mudar o fluxo).
## Critério de conclusão:
- [ ] nenhum estilo global de elemento sobrescreve shadcn
- [ ] tema escuro consistente em todas as telas
- [ ] navegação por teclado e skip link funcionando
- [ ] home sem "slop": 1 ação primária por card, empty state útil
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 20 --handoff "<resumo>"`
