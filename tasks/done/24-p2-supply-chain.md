# Task: P2 — Supply chain e remoção do React Query morto
## Agente: `frontend`
## Módulo: `studio`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: fix
## Escopo:
- `apps/web/package.json`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`
- `apps/web/src/lib/utils.ts`
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/providers.tsx`
- `apps/web/src/components/ui/badge.tsx`
- `apps/web/src/components/ui/button.tsx`
- `apps/web/src/components/ui/card.tsx`
- `apps/web/src/components/ui/input.tsx`
- `apps/web/src/components/ui/label.tsx`
- `apps/web/src/components/ui/select.tsx`
- `apps/web/src/components/ui/separator.tsx`
- `apps/web/src/components/ui/tabs.tsx`
- `apps/web/src/components/ui/textarea.tsx`
## Depende de: [ ] 23-p2-migracoes.md
## O que criar:
- Trocar `cn` de terceiro pelo utilitário local (`clsx` + `tailwind-merge`) e mover `shadcn` para devDependencies.
- Remover `@tanstack/react-query` e o provider morto.
- Reativar `minimumReleaseAge` e remover `allowBuilds` de pacotes não usados (prisma/sharp).
## Critério de conclusão:
- [ ] nenhum import de `cn` de terceiro
- [ ] build/lint/typecheck verdes sem Provider do React Query
- [ ] política de supply chain documentada no yaml
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 24 --handoff "<resumo>"`
