# Task: fix inputs quebrados da pagina de Assets
## Agente: `frontend`
## Módulo: `assets`
## Feature: —
## Prioridade: P0
## Tipo: fix
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/assets/page.tsx`
- `apps/web/src/components/ui/field.tsx`
- `apps/web/src/components/ui/file-input.tsx`
## Depende de: [ ] `-`
## Contexto para ler: context/modules/assets/context.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- `apps/web/src/app/assets/page.tsx` tem dois formulários `flex flex-wrap items-end gap-3`: "Gerar imagem" (provider `w-56` + prompt `flex-1` com `Textarea rows={2}`) e "Novo asset" (arquivo `flex-1` + tags `w-56` + botão).
- `ui/input.tsx` é o Input de texto do shadcn/base-ui (`h-8`, `file:h-6 file:bg-transparent file:border-0`) e está sendo reusado para `<input type="file">`.
- `field-hint.tsx` expõe `FieldLabel` (label + ícone "?" com tooltip).

## O que criar:
- `apps/web/src/components/ui/field.tsx` → `Field` (label + hint + controle, alinhamento por linha de base) e `FieldAction` (reserva a altura do label para o botão de submit alinhar com o controle, não com o fundo da coluna).
- `apps/web/src/components/ui/file-input.tsx` → `FileInput` controlado por `name`, com input nativo visualmente escondido (`sr-only`), gatilho estilizado ("Escolher arquivo"), nome do arquivo selecionado e botão "Limpar"; funciona por teclado e mantém o `FormData` com o `File`.
- `apps/web/src/app/assets/page.tsx` → os dois formulários passam de `flex items-end` para `grid` com `Field`/`FieldAction`; form de upload usa `FileInput`; remove o parágrafo de ajuda duplicado (fica só no tooltip do `FieldLabel`).

## Especificação:
Causa raiz dos três sintomas (não mudar nada além disso):
1. `items-end` alinha o **fundo** de colunas de alturas diferentes → labels desalinhados (provider ~32px abaixo de "Prompt / conceito"; "Enviar" abaixo de "Tags"). Corrigir alinhando **topo das labels** e fazendo o botão alinhar com a linha dos controles.
2. `<input type="file">` nativo com `h-8` + `file:bg-transparent` comprime "Escolher arquivo / Nenhum arquivo escolhido". Corrigir com `FileInput` (nada de estilo de input de texto em file input).
3. Texto "Imagem, vídeo, áudio ou PDF até 50 MB." aparece duas vezes (tooltip + `<p>`). Manter uma fonte só.

Regras:
- Não alterar `ui/input.tsx`, `ui/textarea.tsx`, `field-hint.tsx` (usados por outras telas).
- Manter comportamento atual de submit: `POST /api/assets` multipart com `file` + `tags` (string separada por vírgula) e `POST /api/image-providers/generate` com `{ provider, prompt, width: 1080, height: 1920 }`.
- Nada de dependência nova.
- Acessibilidade: label associado ao controle, foco visível, mensagem de arquivo selecionado legível por leitor de tela.

## Critério de conclusão:
- [ ] Nenhum `items-end` em formulário de colunas com alturas diferentes em `assets/page.tsx`
- [ ] `FileInput` mostra nome do arquivo escolhido e permite limpar
- [ ] Texto de ajuda do arquivo aparece uma única vez
- [ ] `pnpm harness check --typecheck` passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 32-fix-inputs-quebrados-da-pagina-de-assets.md`
## Complexidade: baixa

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/queue/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/queue/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/queue/34-home-com-foco-em-edicoes-e-criacao-rapida.md

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/queue/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/queue/34-home-com-foco-em-edicoes-e-criacao-rapida.md
