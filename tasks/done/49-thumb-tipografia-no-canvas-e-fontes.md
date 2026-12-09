# Task: thumb: tipografia no canvas e fontes
## Agente: `frontend`
## Módulo: `assets`
## Feature: thumb-editor-rico
## ACs: AC-5, AC-6, AC-7
## Prioridade: P1
## Tipo: feat
## Escopo (arquivos que esta task vai tocar):
- `packages/contracts/src/thumbnails.ts`
- `apps/web/src/components/canvas/thumbnail-canvas.tsx`
- `apps/web/src/app/layout.tsx`
## Depende de: [x] `48-thumb-prompt-iteravel-backend.md`
## Contexto para ler: context/features/thumb-editor-rico/{spec,plan}.md + context/modules/assets/context.md
## Skills a carregar: codegen.md + frontend.md + ui-ux.md
## O que já existe:
- `ThumbnailConfig` = `{ backgroundAssetId?, backgroundColor?, title?, subtitle?, titleColor?, subtitleColor?, titleSize?, subtitleSize?, overlay? }`.
- `thumbnail-canvas.tsx` — `drawThumbnail(canvas, config, image)` desenha fundo, overlay, título (até 3 linhas, `wrapText`) e subtítulo (até 2), sempre com `ui-sans-serif, system-ui, sans-serif`, `textBaseline='top'`, início em `height * 0.55`, sombra fixa.
- `layout.tsx` — usa `next/font/google` (Geist) com `variable: '--font-geist-sans'` no `<html>`; é o padrão a seguir.
- A página do editor (`thumbnails/page.tsx`) só passa `config` e `backgroundUrl`; **não será tocada nesta task**.

## O que criar:
1. **Contrato** (`thumbnails.ts`)
   - `ThumbnailFontFamily = 'sans' | 'serif' | 'mono' | 'bebas' | 'anton' | 'archivo'`.
   - `ThumbnailTextAlign = 'left' | 'center'`; `ThumbnailTextPosition = 'top' | 'center' | 'bottom'`.
   - `ThumbnailConfig` ganha (todos opcionais, retrocompatíveis):
     `fontFamily?`, `fontWeight?: 400|600|700|900`, `uppercase?: boolean`, `align?`, `verticalAlign?`, `lineHeight?: number` (multiplicador), `shadow?: boolean`, `stroke?: { width: number; color: string } | null`.
   - Constantes úteis: `THUMBNAIL_FONT_FAMILIES` e defaults exportados (ex.: `THUMBNAIL_TEXT_DEFAULTS`) para o canvas e a UI usarem a mesma fonte de verdade.
2. **Fontes** (`layout.tsx`)
   - Carregar Bebas Neue, Anton e Archivo Black via `next/font/google` com variáveis `--font-bebas`, `--font-anton`, `--font-archivo`, aplicadas no `<html>` junto da Geist. Pesos: Bebas Neue 400, Anton 400, Archivo Black 400 (peso real da família é 400; o "weight" do config vira `700/900` apenas para as famílias que suportam).
3. **Canvas** (`thumbnail-canvas.tsx`)
   - Resolver a família: `sans`/`serif`/`mono` → stacks do sistema; `bebas`/`anton`/`archivo` → valor da CSS variable (`getComputedStyle(document.documentElement).getPropertyValue('--font-bebas')`), com fallback para o nome literal `"Bebas Neue"` se a variável não existir.
   - Aplicar `fontWeight`, `uppercase` (`toUpperCase` antes de medir/quebrar), `align` (`ctx.textAlign`, ajustando o X), `verticalAlign` (topo/centro/base do bloco de texto), `lineHeight` (multiplicador nas duas linhas), `shadow` (liga/desliga a sombra atual), `stroke` (`ctx.strokeText` antes do `fillText`, com `lineWidth`).
   - **Carregar fonte antes de desenhar**: `await document.fonts.load(\`${weight} ${size}px ${family}\`)` (e `document.fonts.ready`) antes do primeiro `fillText`; se `fonts.ready` resolver depois do desenho, redesenhar. O `drawThumbnail` pode continuar síncrono, mas o componente deve disparar o desenho após o carregamento.
   - Defaults quando o campo não existir (configs antigas): `sans`, `700`, sem uppercase, `left`, `bottom`, `lineHeight 1.05`, `shadow` ligado, sem stroke.

## Especificação:
- Export PNG continua `canvas.toBlob()`; como o desenho usa a fonte carregada, o PNG acompanha.
- Não mudar a assinatura pública de `drawThumbnail`/`ThumbnailCanvas` além do necessário; a página não passa props novas.
- Nada de dependência nova (next/font já é usado).
- Acessibilidade: `aria-label` do canvas continua descrevendo o título.
- Cuidado com medição: `wrapText` precisa usar a fonte já setada, senão quebra de linha muda no PNG.

## Critério de conclusão:
- [ ] Config antiga (sem os campos novos) renderiza igual a hoje
- [ ] Cada família muda o desenho; display usa a fonte do next/font (não fallback)
- [ ] `uppercase`, `align`, `verticalAlign`, `lineHeight`, `shadow` e `stroke` alteram visivelmente o canvas
- [ ] PNG exportado bate com o canvas (mesma fonte)
- [ ] Typecheck + lint + build passando
## Ao terminar: `pnpm harness finish 49-thumb-tipografia-no-canvas-e-fontes.md`
## Complexidade: média

## Baseline (git)
- tasks/queue/26-p2-contratos-unicos.md
- context/features/edicao-primeiro/plan.md
- context/features/edicao-primeiro/spec.md
- context/features/thumb-editor-rico/plan.md
- context/features/thumb-editor-rico/spec.md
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
- tasks/queue/49-thumb-tipografia-no-canvas-e-fontes.md
- tasks/queue/50-thumb-controles-de-tipografia-e-prompt-editavel-.md
