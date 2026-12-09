# Task: art-director: prompt fiel ao briefing
## Agente: `backend`
## Módulo: `assets`
## Feature: studio-mvp
## Prioridade: P1
## Tipo: fix
## ACs: —
## Escopo (arquivos que esta task vai tocar):
- `.opencode/skill/art-director/SKILL.md`
- `apps/api/src/modules/assets/thumbnails-art.ts`
- `apps/api/src/modules/assets/thumbnails-art.spec.ts`
## Depende de: [x] `44-art-timeouts-coerentes-e-agente-nao-bloqueante.md`
## Contexto para ler: context/modules/orchestration/context.md
## Skills a carregar: codegen.md + backend.md
## O que já existe:
- `thumbnails-art.ts` monta o pedido assim: `Conteúdo: "<title>" (<format>). Briefing: <idea>. Crie a direção visual para um provider de imagem, deixando espaço para texto e um ponto focal claro. Responda no formato CONCEITO / PROMPT / TEXTO NA IMAGEM.`
- `.opencode/skill/art-director/SKILL.md` diz "descreva composição, enquadramento, iluminação e paleta; gere prompts prontos; indique espaço para texto" e exige as 3 seções — **nenhuma regra de fidelidade ao briefing**.
- Evidência do problema (teste real): briefing "fundo escuro com nevoa e luz lateral" gerou um prompt com "fiber-optic lines", "amber-orange network routes" e "glowing core" — elementos que ninguém pediu.
- `extractVisualPrompt()` recorta o bloco `PROMPT:` (ou usa a saída inteira) e corta em 4000 chars.

## O que criar:
1. **Skill** `.opencode/skill/art-director/SKILL.md` — regras de fidelidade no topo:
   - O briefing é **lista de restrições**, não inspiração: todo elemento citado deve aparecer no prompt, e **nenhum** elemento não citado (pessoa, objeto, cor, estilo, texto) pode ser adicionado.
   - Se o briefing não pedir texto na imagem, o prompt deve terminar com `no text, no letters, no watermark, no logos`.
   - Manter a saída em inglês (compatibilidade com providers), mas como **tradução literal**: cada substantivo/adjetivo do briefing tem correspondente direto no prompt.
   - Sem adjetivos de marketing ("cinematic", "epic", "masterpiece") a menos que o briefing peça.
   - Manter o formato CONCEITO/PROMPT/TEXTO (usado por outras telas), mas o bloco PROMPT é o único que vai ao provider.
2. **Pedido em `thumbnails-art.ts`** — colocar o briefing em destaque e explicitar a regra:
   - Briefing do usuário (obrigatório, use exatamente estes elementos): `"<idea>"`.
   - Título/formato como contexto secundário, nunca como fonte de elementos visuais novos.
   - Instrução: "traduza o briefing para um prompt de imagem em inglês; não acrescente elementos que não estejam no briefing; se faltar detalhe, mantenha genérico em vez de inventar".
   - Quando `idea` estiver vazio, usar o título como briefing mínimo (comportamento atual) e permitir que o agente componha livremente — nesse caso a regra de fidelidade vale para o título.
3. **Testes** em `thumbnails-art.spec.ts`:
   - o prompt enviado ao runner contém o briefing entre aspas e a instrução de não inventar;
   - `extractVisualPrompt` segue funcionando com `PROMPT:` e com saída livre;
   - título não aparece como "fonte de elementos" quando há briefing.

## Especificação:
- Não mudar contrato de `ThumbnailArtInput`/`ThumbnailArtResult`.
- Não alterar o provider nem o tempo de execução.
- A skill continua útil para outros fluxos (não amarrar a thumbnails).
- Se a saída vier sem `PROMPT:`, o fallback atual (saída inteira) permanece — mas o pedido novo deve tornar isso raro.
- Prompt final continua limitado a 4000 chars.

## Critério de conclusão:
- [ ] Briefing do usuário vai literalmente no pedido, com a instrução anti-invenção
- [ ] Skill documenta lista de restrições + proibição de adicionar elementos
- [ ] Teste cobre o pedido montado e os dois formatos de saída
- [ ] Typecheck, lint e testes passando
## Ao terminar: `pnpm harness finish 45-art-director-prompt-fiel-ao-briefing.md`
## Complexidade: média

## Baseline (git)
- tasks/queue/26-p2-contratos-unicos.md
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- tasks/done/26-p2-contratos-unicos.md
- tasks/done/32-fix-inputs-quebrados-da-pagina-de-assets.md
- tasks/done/33-edicao-sem-hierarquia-obrigatoria-migracao-v2-co.md
- tasks/done/34-home-com-foco-em-edicoes-e-criacao-rapida.md
- tasks/done/35-orquestrador-com-contexto-da-edicao-e-skills-por.md
- tasks/done/36-skills-de-edicao-de-conteudo.md
- tasks/done/37-responsivo-do-formulario-gerar-arte.md
- tasks/done/38-sidebar-com-navegacao-do-sistema.md
- tasks/done/39-harness-escopo-e-worktree-em-lotes-paralelos.md
- tasks/done/40-configuracao-do-provider-openai-por-env.md
- tasks/done/41-thumbnails-usar-constantes-de-canvas.md
- tasks/done/42-provider-openrouter-de-imagem.md
- tasks/done/43-asset-gerado-custo-e-nome-legivel.md
- tasks/done/44-art-timeouts-coerentes-e-agente-nao-bloqueante.md
- tasks/queue/45-art-director-prompt-fiel-ao-briefing.md
