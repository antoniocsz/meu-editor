# Task: responsivo do formulario gerar arte
## Agente: `frontend`
## Módulo: `assets`
## Feature: —
## Prioridade: P0
## Tipo: fix
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
## Depende de: [ ] `-`
## Contexto para ler: context/modules/assets/context.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- `page.tsx:209` — `<form className="flex flex-wrap items-end gap-2">` com 4 colunas: ideia (`min-w-48 flex-1`), provider (`w-full sm:w-52`), modelo (`w-full sm:w-44`) e botão.
- `ui/select.tsx` — `SelectTrigger` tem `w-fit` por padrão; nesta página nenhum trigger recebe `w-full`.
- Já existe `apps/web/src/components/ui/field.tsx` com `Field` e `FieldAction` (task 32), usados em `app/assets/page.tsx` e `app/page.tsx`.

## O que criar:
- Reestruturar **apenas o form "Gerar arte com agente"** para o mesmo padrão das outras telas: `grid` com colunas explícitas no desktop e empilhamento no mobile, `Field`/`FieldAction` para alinhar label e controle pelo topo, e `SelectTrigger className="w-full"` nos selects de Provider e Modelo.
- O texto do provider é longo ("Manual (SVG gerado localmente)") — garantir que caiba na coluna sem invadir a vizinha e sem cortar o valor de forma ilegível (largura mínima da coluna + truncamento com reticências já existente no trigger).

## Especificação:
Comportamento atual com defeito (screenshot do usuário em ~1180px):
1. O trigger do Provider (texto de 208px+) ignora a largura da coluna e **sobrepõe** a coluna de Modelo.
2. O trigger de Modelo fica mais estreito que a coluna e o valor "glm-5.3-flash" encosta/hidden na borda.
3. `items-end` alinha o botão ao fundo da coluna mais alta, desalinhando do topo dos controles.

Regras:
- Não alterar comportamento de submit: payload continua `{ provider, model, width: 1280, height: 720 }` (+ `idea` quando preenchido).
- Não alterar `ui/select.tsx` (mudaria outras telas) — passar `w-full` no ponto de uso.
- Não mexer no restante da página (canvas, configuração, variações) nem em outras telas.
- Mobile (<768px): uma coluna, campos em largura total, botão alinhado à esquerda.

## Critério de conclusão:
- [ ] Nenhum trigger vaza da coluna em 1180px, 1024px e 768px
- [ ] Valor do Provider legível (truncado com reticências quando necessário)
- [ ] Botão alinhado com o topo dos controles no desktop e abaixo deles no mobile
- [ ] Typecheck + lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 37-responsivo-do-formulario-gerar-arte.md`
## Complexidade: baixa

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/queue/37-responsivo-do-formulario-gerar-arte.md
