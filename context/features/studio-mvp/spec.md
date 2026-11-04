# Spec: studio-mvp

> Fonte da verdade do MVP do estúdio. Tasks referenciam esta spec via `## Feature: studio-mvp`.

## Problema

Falta um ambiente único para planejar campanhas, escrever roteiros, gerar/editar imagens e
thumbnails, montar vídeos e exportar pacotes para redes sociais.

## Comportamento esperado

1. Criar **marca**, **produto**, **campanha** e **conteúdo**; navegar e editar esses registros.
2. Escrever **roteiro** com versões e montar **storyboard** com cenas.
3. Subir e organizar **assets** locais (imagem/vídeo/áudio) com metadados.
4. Criar/editar **thumbnail** (upload + canvas) e exportar PNG.
5. Acionar **skills especialistas** via OpenCode (roteirista, diretor de arte, estrategista) e
   receber saídas estruturadas (texto/variações).
6. Montar **timeline** simples (trim/concat/legendas/áudio/overlay) com preview no browser.
7. **Renderizar/exportar** vídeo em 9:16, 16:9 e 1:1 com metadados por plataforma.
8. Conectar **providers de imagem** plugáveis (upload/manual no MVP; OpenAI/Gemini/ComfyUI como stubs).
9. Rodar o fluxo fim-a-fim campanha → roteiro → thumbnail → vídeo → export.

## Critérios de aceitação

- [ ] AC-1 — Criar/editar marca, produto, campanha e conteúdo; listar por campanha.
- [ ] AC-2 — Roteiro com versões e storyboard com cenas ordenáveis.
- [ ] AC-3 — Upload de assets com metadados (tipo, dimensões, duração, tags) e biblioteca.
- [ ] AC-4 — Thumbnail editável no canvas e exportável como PNG.
- [ ] AC-5 — Skill de agente (via OpenCode/GLM) gera roteiro/variação e a saída vira versão.
- [ ] AC-6 — Timeline MVP com trim/concat/legendas/áudio/overlay e preview.
- [ ] AC-7 — Render FFmpeg em 9:16/16:9/1:1 + pacote de metadados.
- [ ] AC-8 — Fluxo e2e campanha→export coberto por teste.
- [ ] AC-9 — Interface de provider de imagem com implementação manual e stubs.

## Fora de escopo

- Publicação/agendamento direto nas redes.
- Multi-trilha/NLE e efeitos avançados.
- Multiusuário/tenancy/auth.
- Provider pago obrigatório no MVP.
