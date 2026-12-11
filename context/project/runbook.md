# Runbook — meu-editor

> Operação do projeto. Preencha conforme o perfil/stack. O agente deve consultar este arquivo
> antes de qualquer deploy, migration ou operação destrutiva.

## Ambientes

| Ambiente | URL/host | Acesso | Observações |
|---|---|---|---|
| dev | local | — | `pnpm dev` (web :3001, API :3000) |
| desktop | local (Electron) | — | `pnpm desktop`; portas livres escolhidas na abertura; logs em `%APPDATA%/@saas/app-desktop/logs`; chaves de API salvas em Configurações ficam cifradas (safeStorage) em `%APPDATA%/@saas/app-desktop/secrets.json` e valem no lugar das do `.env` |
| instalador | local (Windows) | — | `pnpm desktop:dist` → `apps/desktop/release/Meu-Editor-Setup-<versão>.exe` (NSIS por usuário, sem assinatura). `scripts/stage.mjs` monta `apps/desktop/stage/{web,api,project}`: Next standalone com `node_modules` achatado, API num arquivo (esbuild) + FFmpeg/FFprobe win32-x64, skills `.opencode`. Instalado: dados em `%APPDATA%/@saas/app-desktop/data`; Arquivo › Importar dados copia outra pasta de dados (banco por `VACUUM INTO`, origem só leitura, backup dos dados atuais em `data-backup-<data-hora>`) |
| legendas automáticas | local | — | Motor local baixado sob demanda para `DATA_DIR/whisper` (whisper.cpp b5907 win-x64 CPU + `ggml-small-q5_1.bin`, SHA-256 fixos em `transcription/local-engine.ts`); fora do Windows x64, `WHISPER_CPP_BIN` (+ `WHISPER_CPP_MODEL`). OpenAI: `whisper-1` (troca por `OPENAI_TRANSCRIBE_MODEL`). Áudio temporário em `DATA_DIR/tmp/transcribe-*`, apagado no fim |
| staging | | | |
| prod | | | |

## Deploy

1. [pré-requisitos: migrations, env vars, backup]
2. [comando/serviço de deploy]
3. [verificação pós-deploy: healthcheck, smoke test]

## Rollback

1. [como reverter a versão anterior]
2. [como restaurar dados, se aplicável]

## Banco de dados

- Migrations: [ferramenta e comando]
- Reversibilidade: [migrations são reversíveis? plano B]
- Backup: [frequência, onde, como restaurar]

## Segredos e configuração

- Onde vivem (nunca no repositório): `.env` na raiz do repositório local (gitignored) ou variável
  de ambiente do processo em deploy/CI. O `.env.example` versionado documenta as chaves sem valor.
- Carregamento: a API chama `process.loadEnvFile()` ao subir e procura `.env` no diretório atual e
  nos pais até a raiz do repo. Variável já exportada no shell tem precedência sobre o arquivo.
- Como rotacionar: revogar a chave no provedor, gerar outra, atualizar o `.env` local (ou o env do
  deploy) e reiniciar a API — `tsx watch` recarrega ao salvar, mas o `.env` só é lido no boot.

| Variável | Obrigatória | Default | Função |
|---|---|---|---|
| `OPENAI_API_KEY` | não | — | chave da OpenAI; sem ela o provider `openai` fica indisponível |
| `OPENAI_IMAGE_MODEL` | não | `gpt-image-1-mini` | modelo de imagem (o `gpt-image-1` custa ~4x mais) |
| `OPENROUTER_API_KEY` | não | — | chave da OpenRouter; sem ela o provider `openrouter` fica indisponível |
| `OPENROUTER_IMAGE_MODEL` | não | `openai/gpt-image-2` | modelo de imagem (~US$ 0,006–0,0135/imagem no comparativo oficial) |
| `GEMINI_API_KEY` | não | — | Gemini/Imagen — integração pendente, só marca disponibilidade |
| `COMFYUI_URL` | não | — | ComfyUI local — integração pendente, só marca disponibilidade |
| `DATA_DIR` | não | `./data` | diretório do SQLite e dos assets |
| `PORT` | não | `3000` | porta HTTP da API Fastify |
| `ORCHESTRATOR` | não | — | `mock` desliga o agente e responde localmente |

Regras:

- Nunca commitar chave nem colar valor real em tasks, sessões ou handoffs.
- `.gitignore` ignora `.env` e `.env.*` e libera apenas `!.env.example`; confira com `git status`
  antes de commitar.

## Incidentes

- Contato/on-call:
- Dashboard/logs:
- Runbook de incidente:
