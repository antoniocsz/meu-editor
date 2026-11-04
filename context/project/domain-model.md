# Modelo de domínio — meu-editor

## Contexto

Estúdio interno (single-user) para produzir e editar mídia de redes sociais: roteiros, imagens,
thumbnails e vídeos; com agentes especialistas orquestrados pelo OpenCode, geração híbrida de
imagens (API/local/upload) e exportação de arquivos (sem publicação direta).

## Entidades

| Entidade | Papel |
|---|---|
| `Brand` | identidade visual/verbal (cores, fontes, tom, logo) |
| `Product` | produto/serviço a promover, ligado a uma marca |
| `Campaign` | objetivo, público, período, canais e métricas esperadas |
| `ContentPiece` | peça de conteúdo (vídeo, carrossel, post, thumbnail) ligada a campanha/produto |
| `Script` | roteiro (hook, corpo, CTA), versões e status |
| `Storyboard` | sequência de `Scene` (visual, fala, duração, asset de referência) |
| `Scene` | unidade do storyboard/timeline (texto, mídia, duração, transição) |
| `Asset` | imagem, vídeo, áudio, thumbnail ou documento; metadados + arquivo local |
| `Variant` | variação de título/thumbnail/roteiro para teste (A/B) |
| `Export` | render/arquivo final + formato (9:16, 16:9, 1:1) + legenda/hashtags |
| `PublicationPlan` | metadados por plataforma (título, descrição, hashtags, capa) — export-only |
| `AgentRun` | execução de skill/agent (papel, modelo, prompt, saída, custo/tokens) |

## Módulos (bounded contexts)

| Módulo | Responsabilidade |
|---|---|
| `studio` | marcas, produtos, campanhas, conteúdos e organização do workspace |
| `writing` | roteiro, ganchos, CTA, variações de copy e storyboard |
| `assets` | biblioteca, ingest/upload, geração de imagem, thumbnails e canvas de edição |
| `video` | timeline, preview, cortes/trim, legendas, áudio e render/export |
| `publishing` | formatos por plataforma, metadados e pacote de exportação |
| `orchestration` | sessões OpenCode, skills, papéis, modelos (GLM/MiMo) e prompts |
| `providers` | adaptadores de geração (API de imagem, ComfyUI/local, TTS etc.) |
| `storage` | filesystem de assets, SQLite de metadados e jobs de render |

## Fluxos principais

1. **Campanha → conteúdo**: campanha/produto → briefing → roteiro → storyboard → assets → edição → export.
2. **Thumbnail**: referência/brand → variações geradas (API/local) → canvas (upload/ajuste) → export.
3. **Vídeo**: timeline com cenas/assets → preview → render FFmpeg (9:16/16:9/1:1) → export + metadados.
4. **Agente**: usuário aciona skill (roteirista/art director/etc.) → OpenCode orquestra modelo → saída
   estruturada → vira versão/asset no conteúdo.

## Não-objetivos (por ora)

- Publicação/agendamento direto nas redes (só exportar).
- Multiusuário, tenancy e permissões.
- Edição colaborativa em tempo real.
