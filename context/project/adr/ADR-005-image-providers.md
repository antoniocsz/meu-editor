# ADR-005: providers de imagem plugáveis

**Data:** 2026-11-03
**Status:** accepted

## Contexto
Ainda não há provider de imagem escolhido (OpenAI, Gemini, ComfyUI local ou upload).

## Decisão
- Definir uma interface `ImageProvider` com implementações plugáveis.
- MVP começa com **upload/edição manual**; OpenAI/Gemini/ComfyUI entram como adaptadores.
- A geração de prompt pode ser feita pelas skills do OpenCode independentemente do provider.

## Consequências
- O fluxo de thumbnail funciona mesmo sem provider pago.
- Escolher o provider vira configuração, não reescrita.
