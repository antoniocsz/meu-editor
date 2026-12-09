# Spec: thumb-editor-rico

> Fonte da verdade da feature. Task(s) referenciam esta spec via `## Feature: thumb-editor-rico`.
> Criada em 2026-11-13.

## Problema

Gerar a arte da thumbnail é hoje um tiro único: o agente escreve o prompt, o provider gera a imagem e o prompt fica
somente-leitura num `<details>`. Se o resultado não for o que o usuário queria, a única saída é reescrever o briefing
inteiro e pagar outra rodada do agente + imagem.

A tipografia também é rígida: o canvas desenha sempre com a mesma fonte de sistema, sem peso, caixa alta, alinhamento,
posição vertical, entrelinha ou contorno. Para thumbnail de YouTube/Reels isso é justamente o que define o visual.

## Comportamento esperado

1. O prompt visual deixa de ser caixa-preta: aparece em um textarea editável assim que é gerado.
2. O usuário pode **editar** o prompt e mandar gerar a imagem direto daquele texto — sem nova chamada ao agente.
3. O usuário pode **refinar** o prompt com um feedback curto ("mais escuro", "menos névoa", "personagem à direita"),
   e o agente devolve o prompt revisado a partir do anterior — não do zero.
4. O editor de thumbnail ganha **tipografia**: família (display + sistema), peso, tamanho, cor, caixa alta,
   alinhamento, posição vertical, entrelinha e sombra/contorno — aplicados no canvas e no PNG exportado.
5. Variações salvas antes desta feature continuam abrindo, com os novos campos assumindo defaults.

## Critérios de aceitação

- [ ] AC-1 — `POST /api/contents/:id/thumbnails/art/prompt` roda só o `art-director` e devolve `{ prompt, runId }`, sem gerar imagem nem cobrar provider.
- [ ] AC-2 — `POST /api/contents/:id/thumbnails/art` aceita `prompt` explícito: quando presente, pula o agente e envia aquele texto ao provider.
- [ ] AC-3 — `POST /api/contents/:id/thumbnails/art/prompt` aceita `feedback` + `prompt` anterior e devolve o prompt revisado preservando os elementos mantidos.
- [ ] AC-4 — A UI mostra o prompt em textarea editável, com ações "Gerar imagem com este prompt" e "Refinar".
- [ ] AC-5 — `ThumbnailConfig` aceita `fontFamily`, `fontWeight`, `uppercase`, `align`, `verticalAlign`, `lineHeight`, `shadow` e `stroke` sem quebrar configs antigas.
- [ ] AC-6 — Canvas e export PNG aplicam os novos campos (família, peso, caixa alta, alinhamento, posição, entrelinha, sombra/contorno).
- [ ] AC-7 — Fontes display (Bebas Neue, Anton, Archivo Black) e de sistema (sans/serif/mono) carregam antes do desenho; o PNG exportado usa a mesma fonte vista na tela.
- [ ] AC-8 — Testes de contrato, typecheck, lint e build passando.

## Fora de escopo

- Chat contínuo com histórico de mensagens.
- Upload de fonte própria / gestão de arquivos de fonte.
- Presets por marca e estilo independente por campo (título vs subtítulo além de tamanho/cor).
- Edição da imagem em si (inpainting, remoção de objeto).
