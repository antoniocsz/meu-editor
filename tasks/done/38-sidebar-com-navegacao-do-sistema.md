# Task: sidebar com navegacao do sistema
## Agente: `frontend`
## Módulo: `studio`
## Feature: —
## Prioridade: P1
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/components/app-shell.tsx`
- `apps/web/src/app/agentes/page.tsx`
- `apps/web/src/app/configuracoes/page.tsx`
## Depende de: [ ] `-`
## Contexto para ler: context/project/overview.md + context/modules/studio/context.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- `app-shell.tsx` — header fixo com logo + 2 links (Estúdio `/`, Assets `/assets`), skip link e `#conteudo`.
- Páginas: `/` (Edições), `/assets`, `/contents/[id]` (roteiro/storyboard), `/contents/[id]/thumbnails`, `/contents/[id]/videos`.
- `ContentFlow` é a sub-navegação dentro de uma edição (Roteiro → Thumbnail → Vídeo).
- APIs já prontas e sem necessidade de mudança: `GET /api/agent-runs` (aceita `contentId` opcional, `limit`, `offset`) e `GET /api/image-providers` (retorna disponibilidade + motivo).
- `AGENT_MODELS` em `packages/contracts/src/agents.ts` expõe os modelos por papel.

## O que criar:
- `app-shell.tsx` → sidebar fixa à esquerda (desktop) com 4 seções: **Edições** (`/`), **Assets** (`/assets`), **Agentes** (`/agentes`), **Configurações** (`/configuracoes`); em telas pequenas, barra compacta/colapsável que não roube largura do conteúdo. Manter o logo, o skip link, `aria-current="page"`, foco visível e o `<div id="conteudo">`.
- `app/agentes/page.tsx` (novo) → histórico global de execuções: skill, modelo, status (ok/erro), data, e a saída expansível (`details`); filtro simples por skill se for barato. Estado vazio com próximo passo.
- `app/configuracoes/page.tsx` (novo) → **somente leitura** na v1: providers de imagem com disponibilidade e motivo (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `COMFYUI_URL`), modelos de agente por papel e o modelo padrão. Deixar explícito o que está implementado vs. apenas previsto.

## Especificação:
- Reusar `Button`/`Badge`/`Card`/`Select` e o padrão de página existente (`'use client'` + `api` de `@/lib/api` + estados de loading/erro/skeleton). Não usar MVVM/react-query.
- Sidebar não pode causar scroll horizontal em 375px; conteúdo continua centralizado com `max-w-*`.
- Item ativo = rota atual (`pathname === href` para `/`, `startsWith` para as demais).
- Não alterar páginas de conteúdo nem `ContentFlow`.
- Nenhuma dependência nova; nenhuma chamada de API nova além das duas citadas.
- Em Configurações, provider não implementado deve aparecer como "previsto — integração pendente", não como disponível.

## Critério de conclusão:
- [ ] 4 seções navegáveis com estado ativo correto, inclusive em `/contents/[id]` (nenhuma marcada) 
- [ ] Sem scroll horizontal em 375, 768 e 1180 px
- [ ] `/agentes` lista execuções reais e expande a saída
- [ ] `/configuracoes` mostra disponibilidade dos providers e distingue implementado de previsto
- [ ] Typecheck + lint passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 38-sidebar-com-navegacao-do-sistema.md`
## Complexidade: média

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/done/37-responsivo-do-formulario-gerar-arte.md
- tasks/queue/38-sidebar-com-navegacao-do-sistema.md
