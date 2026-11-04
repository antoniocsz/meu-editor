# ADR-003: preview no browser + render FFmpeg; MVP sem NLE

**Data:** 2026-11-03
**Status:** accepted

## Contexto
Edição de vídeo é a parte mais pesada. O MVP precisa de cortes, concatenação, legendas, áudio e overlays.

## Decisão
- Edição com timeline simples (trim/concat/legendas/áudio/overlay) — **sem multi-trilha/NLE**.
- Preview leve no browser (WebCodecs/player); render final no servidor com FFmpeg.
- Formatos de export: 9:16, 16:9, 1:1.

## Consequências
- O browser não precisa renderizar em alta qualidade; o servidor é a fonte do arquivo final.
- Multi-trilha/efeitos avançados ficam para uma fase posterior.
