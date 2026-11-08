# providers — Status

## Handoff

- Feito: provider `openai` configurável por `.env` (task 40) — a API carrega o `.env` mais próximo
  via `process.loadEnvFile()` (diretório atual e pais, parando na raiz do repo; variável já
  exportada tem precedência), default de modelo virou `gpt-image-1-mini` (sobrescrevível por
  `OPENAI_IMAGE_MODEL`) e `.env.example` + tabela de variáveis no runbook.
- Feito: provider `openrouter` (task 42) — `POST https://openrouter.ai/api/v1/images` com `fetch`
  nativo e `AbortSignal.timeout(120_000)`, corpo `{ model, prompt, aspect_ratio }`;
  `OPENROUTER_IMAGE_MODEL` (default `openai/gpt-image-2`) e `aspect_ratio` derivado de
  `width`/`height` pela proporção mais próxima em escala logarítmica (`1:1` sem dimensões). O asset
  é salvo por `saveGenerated` com o `media_type` devolvido pela API (`png`/`jpg`/`webp`, fallback
  `image/png`). `ImageProviderInfo.model` expõe o modelo configurado na página de Configurações.
- Pendências: adaptadores `gemini` e `comfyui` (só marcam disponibilidade); implementação do MVP;
  persistir `usage.cost` do OpenRouter em telemetria (a resposta já é tipada com ele).
- Decisões: sem `dotenv` (Node 22 resolve); `.env` não é lido sob Vitest para o teste não depender
  do host; Gemini/ComfyUI seguem sem integração, então `.env.example` os marca como pendentes;
  OpenRouter sem SDK e sem dependência nova; o enum de providers da rota de geração e o
  `IMAGE_PROVIDER_IDS` de `thumbnails.ts` acompanham o contrato (escopo estendido com aprovação).
