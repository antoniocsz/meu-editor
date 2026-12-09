# Task: home com foco em edicoes e criacao rapida
## Agente: `frontend`
## Módulo: `studio`
## Feature: edicao-primeiro
## Prioridade: P0
## Tipo: feat
## ACs: AC-5, AC-6
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/page.tsx`
- `apps/web/src/components/create-wizard.tsx`
- `apps/web/src/components/onboarding.tsx`
## Depende de: [x] `33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md`
## Contexto para ler: context/modules/studio/context.md + context/features/edicao-primeiro/{spec,plan}.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- `app/page.tsx` — header com 4 badges de contagem, `Onboarding` ("Comece por aqui"), `CreateWizard` ("Novo conteúdo em 4 passos") e 4 cards CRUD (marcas/produtos/campanhas/conteúdos). "Abrir" é `buttonVariants({ variant: 'outline', size: 'sm' })` dentro do 4º card, ao lado de um `Select` de status e de um "Remover" em vermelho.
- `create-wizard.tsx` — escada marca→produto→campanha→conteúdo; o passo 4 exige `campaignId` para habilitar o submit.
- `onboarding.tsx` — repete a mesma escada de 4 etapas com barra de progresso e `localStorage`.
- `33` já tornou `campaignId` opcional na API (`POST /api/contents` aceita só `title` + `format`).

## O que criar:
- `app/page.tsx` → topo vira "Edições": formulário "Nova edição" (título + formato, 1 passo) e lista de edições com título, formato, status e ação "Abrir" **primária**. Contadores de marca/produto/campanha saem do header.
- `create-wizard.tsx` → deixa de ser o bloco principal: passa a criar marca/produto/campanha (contexto opcional) dentro de uma seção secundária recolhida, sem exigir campanha para criar conteúdo.
- `onboarding.tsx` → não repete a escada de cadastro; no máximo uma linha de orientação descartável (ou remove o componente da home).

## Especificação:
Regras de UX (o objetivo é "abrir o app e editar", não "cadastrar taxonomia"):
- Acima da dobra: criar edição e abrir edição existente. Nenhum passo obrigatório antes disso.
- Cadastros de marca/produto/campanha continuam acessíveis (seção recolhida, `details`/card colapsável), preservando criar e remover.
- Exibir "sem campanha" quando `campaignId` for `null` (não omitir o campo silenciosamente).
- Manter o fluxo de exclusão com confirmação e o aviso de cascata; o texto de cascata de marca/produto/campanha deve refletir `SET NULL` para conteúdos (eles não são mais apagados).
- Reusar `Button`/`Card`/`Badge`/`Select` existentes; sem dependência nova; sem alterar `app/assets/page.tsx`.
- Estados de carregamento e erro preservados (skeleton, `role="alert"`).

## Critério de conclusão:
- [ ] Com zero marcas/produtos/campanhas, é possível criar uma edição e abri-la a partir da home
- [ ] "Abrir" é a ação primária de cada edição e aparece acima da dobra
- [ ] Cadastros acessíveis fora do caminho crítico
- [ ] Nenhuma escada de progresso duplicada na home
- [ ] Typecheck + lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 34-home-com-foco-em-edicoes-e-criacao-rapida.md`
## Complexidade: media

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/queue/34-home-com-foco-em-edicoes-e-criacao-rapida.md

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/queue/34-home-com-foco-em-edicoes-e-criacao-rapida.md
