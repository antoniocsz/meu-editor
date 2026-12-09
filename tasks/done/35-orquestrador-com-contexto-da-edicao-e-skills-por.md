# Task: orquestrador com contexto da edicao e skills por categoria
## Agente: `backend`
## Módulo: `orchestration`
## Feature: —
## Prioridade: P0
## Tipo: feat
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/agents.ts`
- `apps/api/src/modules/orchestration/context.ts`
- `apps/api/src/modules/orchestration/context.spec.ts`
- `apps/api/src/modules/orchestration/runner.ts`
- `apps/api/src/modules/orchestration/routes.ts`
- `apps/api/src/modules/orchestration/routes.spec.ts`
## Depende de: [ ] `-`
## Contexto para ler: context/modules/orchestration/context.md + `.opencode/agent/content-writer.md`
## Skills a carregar: codegen.md + backend.md
## O que já existe:
- `runner.ts:72-88` — `listAgentSkills()` lê **todas** as pastas de `.opencode/skill` e devolve `{ id, name, description }`; por isso `mem-search` e `spec-driven` aparecem no painel de conteúdo.
- `runner.ts:121-163` — `runAgent` monta `SKILL.md + regras + prompt do usuário`. Não recebe contexto da edição.
- `routes.ts:39-64` — `POST /api/agent-runs` valida a skill, roda e grava; `contentId` só é usado no histórico.
- `studio/repository.ts` — `getContent`, `getCampaign`, `getProduct`, `getBrand`; `writing/repository.ts` — `listScripts`, `listScenes`.
- `MAX_FULL_PROMPT_CHARS = 16000` declarado em `runner.ts:19` e **não usado**.
- Teste real já validado: `opencode run --agent content-writer --model opencode/mimo-v2.6-flash-free --format json` responde NDJSON com `{"type":"text","part":{"text":"..."}}` — formato que `extractText` já cobre.

## O que criar:
- `context.ts` → `buildContentContext(db, contentId): string` montando um bloco markdown com: título, formato, status; campanha (nome/objetivo/público/canais) ou `sem campanha`; produto e marca (nome, tom, cores); último roteiro (versão, hook, corpo, CTA); cenas (`position`, título, visual, fala, duração). Retorna `''` quando `contentId` é `null` ou não existe.
- `runner.ts` → `AgentRunnerInput.context?: string`; `listAgentSkills({ category }: { category?: AgentSkillCategory })` lendo `category:` do frontmatter (`content` como default); respeitar `MAX_FULL_PROMPT_CHARS` truncando **o contexto** (nunca o prompt do usuário) com marcador `[…contexto truncado]`.
- `routes.ts` → `GET /api/agents/skills?category=content|dev` (default `content`; `category=all` lista tudo); `POST /api/agent-runs` chama `buildContentContext(db, contentId)` e passa em `runAgent`.
- `packages/contracts/src/agents.ts` → `AgentSkillCategory = 'content' | 'dev'` e `AgentSkill.category`. **Não alterar `AGENT_MODELS`** (o mapping atual `opencode-go/mimo-v2.6-flash` foi validado e existe).

## Especificação:
Regras:
- Filtro por categoria é do servidor; o painel (`agent-panel.tsx`) não muda e passa a receber só skills de conteúdo.
- Default `content` quando a skill não declara `category` (compatível com skills ainda não anotadas).
- Contexto é **read-only**: nenhuma escrita em `studio`/`writing`; imports apenas das funções de leitura.
- Segurança: contexto nunca inclui caminho absoluto nem conteúdo de `.env`; só campos do domínio.
- `GET /api/agents/skills` mantém o formato de resposta anterior + o campo novo (contrato retrocompatível).

## Critério de conclusão:
- [ ] `GET /api/agents/skills` retorna apenas `category: 'content'`; `?category=all` inclui as de dev
- [ ] `buildContentContext` cobre conteúdo sem campanha (texto "sem campanha") e conteúdo com roteiro + cenas
- [ ] `POST /api/agent-runs` com `contentId` passa contexto ao runner e o histórico continua gravando só o prompt do usuário
- [ ] `MAX_FULL_PROMPT_CHARS` aplicado ao contexto
- [ ] Typecheck + lint + testes passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 35-orquestrador-com-contexto-da-edicao-e-skills-por.md`
## Complexidade: média

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/queue/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/queue/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/queue/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/queue/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/queue/36-skills-de-edicao-de-conteudo.md
