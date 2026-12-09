# Task: thumb: UI da imagem de referencia
## Agente: `frontend`
## Módulo: `assets`
## Feature: thumb-referencia
## ACs: AC-1, AC-5, AC-6
## Prioridade: P1
## Tipo: feat
## Escopo (arquivos que esta task vai tocar):
- `apps/web/src/app/contents/[id]/thumbnails/page.tsx`
- `apps/web/src/components/ui/file-input.tsx`
## Depende de: [x] `51-thumb-imagem-de-referencia-backend.md`
## Contexto para ler: context/features/thumb-referencia/{spec,plan}.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- Card "Gerar arte com agente": ideia, provider, modelo, botão one-shot, e o card "Prompt visual" (textarea + gerar com prompt + refinar) criado na task 50.
- `POST /api/contents/:id/thumbnails/art` e `/art/prompt` já aceitam `referenceAssetId` (task 51); `/art` envia a imagem como `input_references` ao OpenRouter.
- `GET /api/assets?kind=image` lista as imagens (a página já usa para o fundo da thumbnail).
- `POST /api/assets` (multipart: `file`, `contentId`, `name`, `tags`) cria asset e infere o `kind`.
- `components/ui/file-input.tsx` **não** expõe callback: mantém o `File` interno e depende de `name` no `<FormData>`. Precisa ganhar `onFileChange?: (file: File | null) => void` (opcional, sem quebrar o uso em `<form>` na página de Assets).
- `IMAGE_REFERENCE_MAX_BYTES` (5 MB) existe em `@saas/contracts`.

## O que criar:
1. **Bloco "Imagem de referência (opcional)"** no card de arte:
   - `Select` com as imagens da biblioteca (preview no item não é necessário; mostrar nome), opção "Nenhuma".
   - `FileInput` para enviar uma nova: ao escolher, valida `type.startsWith('image/')` e `size <= IMAGE_REFERENCE_MAX_BYTES`, envia `POST /api/assets` com `contentId`, recarrega a lista e seleciona o asset recém-criado.
   - Prévia 64×64 (`/api/assets/:id/file`) + botão "Remover referência".
   - Linha de aviso: para o agente **analisar** a imagem é preciso modelo multimodal (`mimo-v2.6-flash`); a geração usa a referência em qualquer modelo que aceite `input_references`.
2. **Envio aos endpoints**
   - `/art/prompt` (from scratch e refine) e `/art` passam `referenceAssetId` quando houver.
   - Sem referência, os payloads ficam iguais aos atuais (AC-6).
3. **Estados**
   - Erro de upload (mime/tamanho) no `role="alert"` existente, com mensagem específica.
   - `disabled`/spinner durante upload; não permitir duas ações concorrentes.
   - Mobile: bloco empilha e não gera scroll horizontal em 375px.

## Especificação:
- Reusar `Field`/`FieldAction`/`Select`/`Button`/`Badge` existentes; nada de componente novo além do callback no `FileInput`.
- Não alterar o canvas, os contratos nem as rotas.
- O upload usa o cliente `api.upload` existente (multipart) — sem `fetch` cru.
- Após remover a referência, o próximo envio não pode reutilizar o id antigo.
- O texto de ajuda não pode prometer que todo modelo preserva a referência; falar em "tenta preservar".

## Critério de conclusão:
- [ ] Escolher asset existente e enviar arquivo novo funcionam; o novo vira referência e aparece na lista
- [ ] Referência é enviada nos três fluxos (one-shot, gerar com prompt, refinar)
- [ ] Remover referência limpa a seleção e a prévia
- [ ] Arquivo inválido/grande dá erro específico sem chamar a API
- [ ] Sem referência, payloads idênticos aos atuais
- [ ] Typecheck + lint + build passando
## Ao terminar: `pnpm harness finish 52-thumb-ui-da-imagem-de-referencia.md`
## Complexidade: média

## Baseline (git)
- tasks/queue/26-p2-contratos-unicos.md
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- context/features/thumb-editor-rico/plan.md
- context/features/thumb-editor-rico/spec.md
- context/features/thumb-referencia/plan.md
- context/features/thumb-referencia/spec.md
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
- tasks/done/45-art-director-prompt-fiel-ao-briefing.md
- tasks/done/46-hotfix-agente-espera-stdin-eternamente.md
- tasks/done/47-harness-gate-secrets-e-template-do-api-client.md
- tasks/done/48-thumb-prompt-iteravel-backend.md
- tasks/done/49-thumb-tipografia-no-canvas-e-fontes.md
- tasks/done/50-thumb-controles-de-tipografia-e-prompt-editavel-.md
- tasks/done/51-thumb-imagem-de-referencia-backend.md
- tasks/queue/52-thumb-ui-da-imagem-de-referencia.md
