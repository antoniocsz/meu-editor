# Task: skills de edicao de conteudo
## Agente: `content-writer`
## Módulo: `orchestration`
## Feature: —
## Prioridade: P0
## Tipo: docs
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `.opencode/skill/scriptwriter/SKILL.md`
- `.opencode/skill/art-director/SKILL.md`
- `.opencode/skill/social-strategist/SKILL.md`
- `.opencode/skill/mem-search/SKILL.md`
- `.opencode/skill/spec-driven/SKILL.md`
- `.opencode/skill/script-doctor/SKILL.md`
- `.opencode/skill/storyboard/SKILL.md`
## Depende de: [ ] `-`
## Contexto para ler: context/project/domain-model.md + context/project/glossary.md
## Skills a carregar: — (esta task cria as skills)
## O que já existe:
- 3 skills de criação (`scriptwriter`, `art-director`, `social-strategist`), todas com 12–18 linhas e frontmatter `name` + `description`.
- 2 skills de desenvolvimento no mesmo diretório (`mem-search`, `spec-driven`) — hoje aparecem no painel de conteúdo por falta de categoria.
- Nenhuma skill de **edição**: não há como revisar roteiro existente nem transformar roteiro em cenas.
- O runner injeta o `SKILL.md` inteiro no prompt, sem ferramentas (`content-writer` tem `edit/bash/webfetch: deny`).

## O que criar:
- `script-doctor/SKILL.md` → revisão de roteiro existente. Saída obrigatória em 3 blocos: `## Diagnóstico` (máx. 5 bullets objetivos: hook, ritmo, clareza, CTA, aderência à marca), `## Versão revisada` (roteiro completo, pronto para uso) e `## O que mudou` (lista curta). Regras: cortar 10–20% de gordura sem mudar o argumento; hook em até 2 frases; CTA único; não inventar fatos nem promessas; manter o tom da marca quando informado.
- `storyboard/SKILL.md` → converte roteiro em cenas. Saída em tabela markdown com colunas `#`, `Título`, `Visual`, `Fala`, `Duração (s)`; 5–10 cenas; soma das durações ≈ duração alvo do formato; visual descreve enquadramento/objeto/ação (sem prompt de imagem gigante); fala é o texto exato dito na cena.
- Frontmatter `category` em todas: `content` para `scriptwriter`, `art-director`, `social-strategist`, `script-doctor`, `storyboard`; `dev` para `mem-search`, `spec-driven`.

## Especificação:
Regras de escrita das skills (seguir o padrão das existentes):
- Frontmatter YAML com `name`, `description`, `category` — `description` em uma linha, começando por verbo, sem ponto final.
- Corpo curto (15–30 linhas), em português, com seções `# Título`, regras em bullets e um bloco `## Saída esperada` quando o formato importa.
- Não referenciar ferramentas (a skill roda sem read/write/bash); nada de "leia o arquivo X".
- Não duplicar regra entre skills: `scriptwriter` cria, `script-doctor` revisa, `storyboard` decompõe, `social-strategist` planeja.
- Não alterar `spec-driven`/`mem-search` além de adicionar `category: dev`.

## Critério de conclusão:
- [ ] 7 skills com `category` no frontmatter (5 `content`, 2 `dev`)
- [ ] `script-doctor` devolve os 3 blocos (Diagnóstico / Versão revisada / O que mudou)
- [ ] `storyboard` devolve tabela com as 5 colunas e durações somando o alvo
- [ ] Nenhuma skill manda usar ferramentas
- [ ] `pnpm harness check` passando
## Ao terminar: atualizar status.md, rodar `pnpm harness finish 36-skills-de-edicao-de-conteudo.md`
## Complexidade: média

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/active/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/queue/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/queue/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/queue/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/queue/36-skills-de-edicao-de-conteudo.md

## Baseline (git)
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/queue/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/queue/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/queue/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/queue/36-skills-de-edicao-de-conteudo.md
