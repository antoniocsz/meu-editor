# orchestration — Status

## Estado atual

- `POST /api/agent-runs` valida a skill, monta o prompt e executa a CLI do OpenCode (ou mock), gravando em `agent_runs`.
- `GET /api/agents/skills?category=content|dev|all` filtra pelo frontmatter `category` da skill; default `content`, `all` lista tudo.
- `context.ts` monta o contexto read-only da edição (edição, campanha, produto, marca, último roteiro, cenas); entra no prompt, nunca no histórico.
- Prompt completo limitado a `MAX_FULL_PROMPT_CHARS`, truncando só o contexto com `[…contexto truncado]`.

## Handoff

- Feito: `buildContentContext` + `formatContentContext`; `AgentSkillCategory`/`AgentSkill.category`; filtro de skills por categoria no runner e na rota; `context` no `AgentRunnerInput`; truncamento do contexto.
- Pendências: skills de conteúdo ganham `category` explícito na task 36 (default `content` já cobre); `contents.campaign_id` só fica anulável na task 33 — o contexto já trata ausência de campanha.
- Decisões: formatação separada da leitura (`formatContentContext` puro) para testar "sem campanha" sem depender da migração v2; `listAgentSkills` aceita `dir` apenas como seam de teste; skill desconhecida continua validada contra a lista completa (inclui `dev`).
