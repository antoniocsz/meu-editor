# providers — Status

## Handoff

- Feito: provider `openai` configurável por `.env` (task 40) — a API carrega o `.env` mais próximo
  via `process.loadEnvFile()` (diretório atual e pais, parando na raiz do repo; variável já
  exportada tem precedência), default de modelo virou `gpt-image-1-mini` (sobrescrevível por
  `OPENAI_IMAGE_MODEL`) e `.env.example` + tabela de variáveis no runbook.
- Pendências: adaptadores `gemini` e `comfyui` (só marcam disponibilidade); implementação do MVP.
- Decisões: sem `dotenv` (Node 22 resolve); `.env` não é lido sob Vitest para o teste não depender
  do host; Gemini/ComfyUI seguem sem integração, então `.env.example` os marca como pendentes.
