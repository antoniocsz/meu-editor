# Revisão de UI/UX — heurísticas de Nielsen

**Data:** 2026-12-07 · **Base:** app rodando no Electron (1440×900) com os dados reais, e leitura
do código de `apps/web/src`. Severidade na escala de Nielsen: **4** catastrófico · **3** grave ·
**2** médio · **1** cosmético.

## O que já está bom (manter)

- Skip link, `aria-label` em botões de ícone, `aria-current` na navegação e no stepper.
- Empty states dizem o próximo passo ("Nenhum clipe ainda. Escolha um vídeo… e clique em…").
- Confirmação de remoção diz **o que mais** será apagado (cascata) — ótima prevenção de erro.
- Stepper `Roteiro → Thumbnail → Vídeo` com "Próximo:" dá um caminho claro na edição.
- Criação rápida (título + formato) e contexto de marketing recolhido: bom para iniciante.

## Achados por prioridade

| # | Sev. | Heurística | Onde | Problema | Recomendação |
|---|---|---|---|---|---|
| 1 | 3 | H8 Minimalismo · H1 Estado | Thumbnail (`contents/[id]/thumbnails/page.tsx`) | O canvas — o objeto sendo editado — começa a ~950px, abaixo de dois cards de geração com IA. Ao mexer na tipografia (coluna direita, ~1.500px) o canvas sai da tela: o usuário altera sem ver o resultado. | Layout de editor: canvas fixo (`sticky`) à esquerda e painel à direita com abas **Texto · Fundo · Gerar com IA**. "Salvar variação" e "Exportar PNG" numa barra fixa acima do canvas. |
| 2 | 3 | H3 Controle · H5 Prevenção | Thumbnail | Não há aviso de alterações não salvas (a timeline tem `beforeunload`, a thumbnail não). Trocar de etapa no stepper descarta a edição sem aviso. | Estado `dirty` + `beforeunload` (o Electron já mostra o diálogo nativo — ver `will-prevent-unload` em `apps/desktop/src/main.ts`) e o mesmo rótulo "Salvar / Salvo" da timeline. |
| 3 | 3 | H8 · H1 | Vídeo (`contents/[id]/videos/page.tsx`) | O preview 9:16 ocupa a largura inteira → ~1.600px de altura. Clipes, legendas e "Renderizar" ficam 2 telas abaixo; não dá para ver o preview e mexer na timeline ao mesmo tempo. | Limitar o preview a `max-h-[70vh]` (centralizado) e colocar Clipes/Legendas/Overlays numa coluna ao lado em ≥1280px. Uma faixa de timeline horizontal com os clipes ajudaria a reconhecer a ordem (H6). |
| 4 | 3 | H4 Consistência | Etapas da edição | As 3 telas da mesma edição têm cabeçalhos diferentes: Roteiro mostra "← voltar ao estúdio" + título da edição; Thumbnail e Vídeo mostram só "Thumbnail"/"Timeline", sem o nome da edição nem volta. Larguras também mudam (`max-w-5xl` no roteiro, largura total nas outras, `max-w-7xl` na home). "Estúdio" não existe na navegação (lá é "Edições"). | Um `EditionHeader` compartilhado: breadcrumb **Edições › {título}**, formato e status, com o stepper logo abaixo. Uma largura única por tipo de tela. |
| 5 | 3 | H7 Flexibilidade · H10 Ajuda | Configurações | A tela manda "defina a variável de ambiente e reinicie a API". No app desktop o usuário não tem terminal nem `.env` à vista. | No desktop, permitir informar as chaves de API na própria tela (guardadas com `safeStorage` do Electron) e reiniciar a API sozinho. Até lá, um botão "Abrir pasta do .env". |
| 6 | 2 | H8 · H6 | Roteiro (`contents/[id]/page.tsx`) | O formulário de nova versão fica sempre aberto e vazio **acima** das versões existentes; o painel Agentes lista todas as execuções (24+) no meio da página e empurra o Storyboard para baixo. | Mostrar a versão mais recente primeiro; "Nova versão" vira botão que duplica a atual para edição. Histórico de execuções limitado às 3 últimas, com "ver todas" levando a /agentes. |
| 7 | 2 | H1 Estado | Roteiro, cenas, agente | "Nova versão", "Salvar", "Adicionar cena" e as setas de ordem não têm estado de carregamento nem confirmação; o erro do card aparece como texto vermelho solto. | Mesmo padrão da home: botão `disabled` + spinner + `role="status"` com "Versão 3 criada". Um toast/região `aria-live` global evita repetir isso em cada tela. |
| 8 | 2 | H1 · H10 | Botões primários desabilitados | "Executar", "Gerar imagem", "Adicionar clipe", "Renderizar" e "Gerar imagem com este prompt" aparecem num amarelo apagado sem dizer por quê. | Texto curto ao lado ou tooltip: "Escreva um pedido para executar", "Adicione um clipe para renderizar". |
| 9 | 2 | H2 Mundo real | Thumbnail, Assets, Agentes, Configurações | Jargão do sistema na interface: "Provider", "skill", `art-director`, `glm-5.3-flash`, `input_references`, `image/svg+xml`, tags `generated`/`openrouter`, status `ok`/`erro`, "Overlay (0–0.9)", "Entrelinha 1,05", "Play". | Nomes de usuário: "Serviço de imagem", "Especialista: Diretor de arte", "Modelo rápido / multimodal", "Escurecer fundo (0–90%)", "Espaçamento entre linhas", "Reproduzir". Ids técnicos só num detalhe expansível. |
| 10 | 2 | H6 Reconhecer | Legendas e overlays (vídeo) | "início"/"fim" são só placeholders — somem ao digitar e não dizem a unidade. | Labels visíveis "Início (s)" / "Fim (s)"; pré-preencher com o tempo atual do player ("usar tempo atual"). |
| 11 | 2 | H5 Prevenção | Home — lista de edições | O status é um `Select` que grava na hora; um clique errado muda o status sem aviso. O contador de edições aparece duas vezes (cabeçalho e card). | Status como badge; mudar status pelo menu "⋯" da linha, ou no cabeçalho da edição. Um contador só. |
| 12 | 2 | H3 Controle | Remoções (home, assets, roteiro, variações) | `window.confirm` + exclusão definitiva, sem desfazer. | Para itens leves (cena, variação, asset), excluir na hora com toast **"Removido · Desfazer"** (soft delete por alguns segundos); manter o confirm só para a edição inteira. |
| 13 | 2 | H7 Eficiência | Geral (desktop) | Nenhum atalho de teclado. Em app desktop o usuário espera `Ctrl+S` (salvar variação/timeline), `Ctrl+N` (nova edição) e `Ctrl+K` (buscar). Assets (23 itens) e Edições não têm busca nem filtro por tipo/tag. | Atalhos via menu do Electron ou `keydown` na web; campo de busca + filtro por tipo em Assets e Edições. Em Assets, ação "Usar nesta edição" além de "Remover". |
| 14 | 2 | H9 Erros | Alertas de erro | "Não foi possível concluir a ação" + a mensagem crua do servidor (ex.: "erro interno"). Em Agentes, `erro` é só um badge; o motivo fica escondido em "Ver saída". | Mensagem diz o que fazer: "O serviço de imagem recusou a chave. Confira em Configurações." Em Agentes, a primeira linha do erro visível ao lado do badge. |
| 15 | 1 | H8 | Campos | Quase todo label tem um ícone (i); em telas densas (thumbnail tem ~20) vira ruído. | Manter (i) só onde o termo não é óbvio; o resto vira texto de ajuda curto, ou sai. |
| 16 | 1 | H4 | Microcopy | "1 variações", "0 roteiro(s)", "1 marcas · 1 produtos", botões ora "Remover", ora "remover/editar/fechar"; marca "meu-editor" na sidebar e "Meu Editor" na janela. | Função `plural()` única; botões sempre com inicial maiúscula; nome do produto padronizado. |
| 17 | 1 | H8 | Desktop em modo dev | O indicador "N" do Next aparece no canto inferior esquerdo. | `devIndicators: false` no `next.config.ts` (some sozinho no `pnpm desktop:prod`). |

## Andamento

- **Feito (task 54, 2026-12-09):** achados 1, 3, 4 e 17 — cabeçalho comum `EditionHeader`,
  thumbnail com canvas fixo + abas, vídeo com preview limitado e lado a lado, largura única e
  indicador do Next desligado.
- **Feito (task 55, 2026-12-09):** achado 11 (status sai da lista da home) e parte do 13
  (busca e filtro em Edições); renomeações do achado 9 na navegação.
- **Feito (task 56, 2026-12-09):** achado 2 (alterações não salvas, Ctrl+S e aviso ao sair na
  thumbnail).
- **Feito (task 57, 2026-12-09):** editor de vídeo com linha do tempo em faixas e inspetor;
  Ctrl+S e aviso ao sair também no vídeo.
- **Feito (task 58, 2026-12-09):** achado 5 — chaves de API na tela de Configurações do desktop
  (cifradas com `safeStorage`, API reinicia sozinha); linguagem da tela sem jargão.
- **Feito (task 59, 2026-12-09):** achados 7 e 12 — avisos globais com "Desfazer" em remoções
  leves; carregamento e confirmação nas ações do Roteiro.
- **Feito (task 60, 2026-12-09):** achados 8, 9, 14 e 16 — motivos nos botões desabilitados,
  linguagem sem jargão, erros com orientação, `plural()` único; parte do 6 (3 últimas execuções).
- **Feito (task 61, 2026-12-09):** achado 6 completo — "Nova versão" duplica a atual e abre em
  edição; versões anteriores recolhidas.
- **Feito (task 62, 2026-12-09):** achado 13 — Ctrl+K (busca rápida), Ctrl+N (nova edição), busca e
  filtro por tipo na Biblioteca. Fica de fora "Usar nesta edição" nos arquivos.
- **Feito (task 63, 2026-12-09):** achado 15 — (i) só onde o termo não é óbvio (60 → 30).
- **Próximo:** instalador Windows. O achado 10 já foi coberto pelo inspetor do vídeo (task 57):
  "Início (s)"/"Fim (s)" com label visível.

## Ordem sugerida

1. **Layout de editor** (achados 1, 3, 4): é o maior ganho de uso — ver o resultado enquanto edita.
2. **Segurança do trabalho** (2, 12): aviso de não salvo na thumbnail e desfazer em remoções leves.
3. **Feedback e linguagem** (7, 8, 9, 10, 14, 16): mudanças pequenas, muitas telas.
4. **Desktop** (5, 13, 17): chaves na tela de Configurações, atalhos e busca.
