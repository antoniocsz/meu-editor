# Overview — meu-editor

> Rascunho do Bloco 1 da context-interview. Corrija o que estiver errado.

## Produto

Estúdio interno de mídia para criar e editar conteúdo de redes sociais: **roteiros de vídeo,
imagens e thumbnails**, com apoio de agentes de IA especialistas. Objetivo: crescer nas redes,
vender produtos e executar campanhas.

## Público

Ferramenta interna de uso pessoal (single-user). Sem multi-tenancy, sem cadastro público.

## Superfície

Web app local-first (Next.js) rodando na máquina do usuário. Desktop (Tauri/Electron) fica como
empacotamento opcional depois, se o fluxo pedir atalhos/arquivos locais.

## Orquestração de IA

O app se conecta ao **OpenCode como agente orquestrador** e oferece skills especialistas
(ex.: roteirista, diretor de arte, thumbnail designer, estrategista social, planejador de campanha).

Modelos aprovados para os papéis:

- `opencode-go/glm-5.3-flash` — rápido para copy, roteiro e planejamento.
- `opencode-go/mimo-v2.6-flash` — análise multimodal/insumos visuais e variações.

## Fluxo desejado (hipótese)

```
briefing/campanha → roteiro → storyboard → assets (imagem/thumbnail) → variações → exportar
```

## Decisões (Blocos 2–7)

- **Vídeo:** edição no MVP (trim/concat/legendas/áudio/overlay), **sem multi-trilha/NLE**.
- **Entidades:** marca, produto, campanha, conteúdo, roteiro, storyboard/cena, asset, variação,
  export e publicação (export-only).
- **Plataformas:** todas (9:16, 16:9, 1:1) — export por plataforma.
- **Imagem:** geração híbrida (API/local/upload); provider ainda não escolhido — começa com
  upload/manual e adaptadores (OpenAI/Gemini/ComfyUI).
- **Stack:** Next.js + Fastify + SQLite + filesystem + FFmpeg; OpenCode como orquestrador.
- **Sem** tenancy/auth/roles (single-user local).
- **Sem** publicação direta no MVP.

