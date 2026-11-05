# Task: P2 — Home guiada em 4 passos
## Agente: `frontend`
## Módulo: `studio`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## Escopo:
- `apps/web/src/app/page.tsx`
- `apps/web/src/components/create-wizard.tsx`
## Depende de: [x] 28-p2-tooltips-forms.md
## O que criar:
- Substituir os quatro formulários simultâneos por um wizard único: Marca → Produto → Campanha → Conteúdo, mostrando só a etapa atual.
- Seleção do pai já criado, avanço automático, retorno por clique na etapa e CTA “Abrir conteúdo” ao concluir.
- Manter as listas de gestão em cards compactos, sem formulários.
## Critério de conclusão:
- [ ] a home mostra um formulário por vez
- [ ] criar uma etapa já seleciona o pai na próxima
- [ ] conteúdo criado oferece link direto para abrir
- [ ] build/typecheck/lint verdes
## Ao terminar: rodar `node scripts/harness/bin/harness.js finish 29 --handoff "<resumo>"`

## Baseline (git)
- tasks/queue/29-p2-home-guiada.md
- tasks/queue/30-p2-fluxo-conteudo.md
- tasks/queue/31-p2-thumbnail-agente.md
