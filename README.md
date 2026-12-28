# Meu Editor

Estúdio local para produzir conteúdo de vídeo e imagem para redes sociais: roteiro e cenas,
thumbnail com IA e edição de vídeo curto com legendas e render em MP4. Single-user e
local-first — roda no seu computador, como app desktop (Electron) ou no navegador.

![Editor de vídeo: player 9:16 com legendas, inspetor da legenda selecionada e linha do tempo com faixas de vídeo, legendas, destaques e áudio](docs/images/video.png)

| Edições | Roteiro e cenas | Thumbnail |
| --- | --- | --- |
| ![Tela inicial com cartões das edições, filtro por status e criação rápida](docs/images/edicoes.png) | ![Roteiro com versões (hook, corpo e CTA) e assistentes de IA](docs/images/roteiro.png) | ![Editor de thumbnail com fundo, tipografia e variações salvas](docs/images/thumbnail.png) |

## O que dá para fazer

- **Edições** — cada peça (vídeo, thumbnail, imagem, carrossel, post) é uma edição com status;
  a tela inicial tem busca, filtro por status e cartões.
- **Roteiro e cenas** — versões de roteiro (hook, corpo, CTA), storyboard ordenável e
  assistentes de IA (Roteirista, Revisor de roteiro, Estrategista de redes, Storyboard).
- **Thumbnail** — canvas 1280×720 com tipografia (amostras de fonte, peso, alinhamento,
  contorno, sombra), fundo por imagem ou arte gerada por IA (Diretor de arte + serviço de
  imagem, com imagem de referência), variações salvas e exportação em PNG.
- **Vídeo** — linha do tempo com faixas (vídeo, legendas, destaques, áudio), inspetor do item
  selecionado, player com atalhos (Espaço, J/K/L) e render em 9:16, 16:9 ou 1:1 com FFmpeg.
- **Legendas automáticas** — "Gerar legendas" transcreve a fala dos clipes (na ordem e nos
  cortes da timeline) e cria blocos curtos de legenda, com Desfazer. Dois motores: OpenAI
  (`whisper-1`, precisa da chave) ou no computador (whisper.cpp + modelo `small`, ~190 MB
  baixados uma vez, a pedido, com hash conferido; o áudio não sai da máquina).
- **Mídia livre (Openverse)** — na Biblioteca, busque imagens e músicas com licença aberta
  (por padrão, só as que permitem uso comercial e modificação) e importe com um clique. Autor e
  licença ficam guardados no arquivo, com "Copiar crédito" para a descrição do vídeo.
- **Avatares** — crie o personagem dos seus vídeos (nome e imagem) e grave a sua voz direto
  no microfone, lendo textos prontos, ou envie um áudio. Cada gravação vira WAV mono e fica
  guardada no avatar e na Biblioteca; a meta é 1 minuto de fala para clonar a voz depois.
- **Falas com a sua voz** — no editor de vídeo, "Falas" puxa o texto do roteiro; cada fala é
  gravada no microfone ou gerada com a voz do avatar. Em Avatares, "Serviço da voz" escolhe quem
  gera: ElevenLabs (clona a voz uma vez na conta; pede o plano Starter ou acima) ou OpenRouter (a
  mesma chave das imagens: clona a cada fala com um trecho de até 30 s das gravações, em modelos
  como Fish Audio S2.1 Pro, ou usa uma voz pronta em português, como a Luana do MAI Voice 2.1), com
  "Ouvir teste" antes de escolher. Nos modelos que aceitam (Gemini, Fish, Qwen), "Jeito de falar"
  descreve a emoção e o ritmo — já vem com um estilo natural, de conversa. As falas entram na faixa "Voz", tocam no player,
  viram legendas com um clique e saem no MP4.
- **Avatar falando no vídeo** — em Avatares, "Bocas" cria um bonequinho pronto (cores à escolha)
  ou recebe uma imagem por formato de boca; a aba "Estilos do DiceBear" sorteia personagens de 7
  estilos (Lorelei, Adventurer, Micah, Avataaars…), com o crédito do autor guardado. Em Falas, "Mostrar o avatar falando" põe o avatar no
  canto ou no centro, com a boca acompanhando a voz na prévia e no MP4. A boca segue o volume da
  voz; com o Rhubarb Lip Sync (MIT, baixado uma vez, ~83 MB) ela segue os sons da fala.
- **Avatares conversando** — cada fala escolhe quem fala ("Quem fala" em Falas), com a voz
  daquele avatar. Vários avatares aparecem no vídeo, cada um no seu canto; só mexe a boca de quem
  está falando. "Colar diálogo" (ou "Puxar do roteiro") entende "Tonho: …" / "Miih: …" e já
  separa as falas com o avatar certo. Com dois ou mais na tela, quem fala fica na frente e maior
  e quem ouve recua um pouco (dá para desligar). "Espelhar" vira o
  avatar para o outro lado, para eles se olharem; as legendas sobem acima das cabeças.
- **Animação dos destaques** — cada destaque pode entrar e sair com Surgir, Subir ou Pop
  (curvas suaves, entrada ~0,3 s e saída ~0,2 s), igual na prévia e no MP4.
- **Batidas da música** — ao escolher a trilha, o app acha o andamento (BPM) e as batidas e
  mostra marcas na linha do tempo; `[` e `]` levam o player à batida anterior/seguinte,
  "Terminar na batida" ajusta o corte do clipe e "Começar na batida" alinha legendas e destaques.
- **Estilo das legendas** — Caixa (frase sobre fundo escuro), Destaque (a palavra falada
  colorida, estilo Reels) ou Palavra (uma palavra por vez, grande), com cor do destaque. O player
  mostra o mesmo estilo do MP4; legendas digitadas também ganham destaque (tempo distribuído pelo
  texto).
- **Biblioteca** — imagens, vídeos, áudios e documentos locais usados nas edições.
- **Segurança do trabalho** — aviso de alterações não salvas, `Ctrl+S` para salvar e
  "Desfazer" ao remover cenas, variações e arquivos.

## Stack

- **Monorepo:** pnpm workspaces + Turborepo, TypeScript, Node.js 22
- **Web:** Next.js 16 (App Router), Tailwind CSS v4 e componentes shadcn/Base UI (`apps/web`)
- **API:** Fastify + SQLite local (`node:sqlite`), arquivos no disco, FFmpeg para render (`apps/api`)
- **Desktop:** Electron (`apps/desktop`) — sobe a API e a web como processos filhos
- **Compartilhado:** `packages/contracts` (tipos e schemas) e `packages/api-client` (cliente HTTP)
- **IA:** assistentes via OpenCode (`glm-5.3-flash` e `mimo-v2.6-flash`); imagem via OpenAI,
  OpenRouter ou o gerador manual local
- **Testes:** Vitest (`pnpm test`)

## Rodar

```bash
pnpm install
pnpm dev            # API em :3000 e web em http://localhost:3001
```

App desktop (a mesma interface numa janela própria, sem terminal à vista):

```bash
pnpm desktop        # Next em modo dev — a primeira abertura compila a interface
pnpm desktop:prod   # faz o build da web e abre em modo produção
```

Instalador Windows (não precisa do repositório nem de Node na máquina de quem instala):

```bash
pnpm desktop:dist   # gera apps/desktop/release/Meu-Editor-Setup-<versão>.exe
```

O instalador é por usuário (sem pedir administrador), deixa escolher a pasta e cria atalhos no
menu Iniciar e na área de trabalho. Não é assinado: na primeira execução o Windows SmartScreen
pode avisar — "Mais informações › Executar assim mesmo". Os assistentes usam a CLI do OpenCode
instalada na máquina (`npm i -g @opencode/cli`).

Testes: `pnpm test` · Typecheck: `pnpm typecheck` · Lint + formatação: `pnpm lint` ·
Fluxo ponta a ponta: `pnpm test:e2e`

## Chaves de API

A geração de imagem real precisa de uma chave da OpenAI ou do OpenRouter (o gerador manual
funciona sem chave). As legendas automáticas pela OpenAI usam a mesma chave; o motor no
computador não precisa de chave.

- **No app desktop:** Configurações › Chaves de API. A chave fica cifrada pelo sistema
  (`safeStorage`) em `%APPDATA%/@saas/app-desktop/secrets.json` e a API reinicia sozinha.
- **No navegador (`pnpm dev`):** crie um `.env` na raiz a partir de `.env.example`
  (`OPENAI_API_KEY`, `OPENROUTER_API_KEY`, …) e reinicie a API.

Uma chave salva no app desktop vale no lugar da do `.env`.

## Dados e logs

- Banco e arquivos: `apps/api/data` no repositório (ou `DATA_DIR`); no app instalado,
  `%APPDATA%/@saas/app-desktop/data` — menu Arquivo › Abrir pasta de dados. Desinstalar não
  apaga os dados.
- Levar edições do repositório para o app instalado: Arquivo › Importar dados de outra pasta… e
  escolha `apps/api/data`. A pasta escolhida só é lida; os dados que o app tinha vão para um
  backup ao lado (`data-backup-<data-hora>`).
- Logs do app desktop: `%APPDATA%/@saas/app-desktop/logs/{api,web}.log` — menu Arquivo › Abrir
  pasta de logs.

## Skill para agentes

[`.claude/skills/meu-editor`](.claude/skills/meu-editor/SKILL.md) ensina um agente (Claude Code)
a montar vídeos no app instalado pela API local: achar a porta, avatares e falas, conversa entre
avatares, legendas, destaques, base animada em HTML e o render. `scripts/me.mjs` faz as chamadas
(`porta`, `get`, `send`, `upload`, `legendas`, `render`) e `scripts/render-pagina.mjs` transforma
uma página animada em MP4. Para usar fora deste repositório, copie a pasta para
`~/.claude/skills/`.

## AlterAI - Agentic OS

O projeto é desenvolvido por tasks com gates (escopo, segredos, lint, typecheck, testes):

```bash
pnpm harness task "<descrição>"      # planejar task (tasks/queue)
pnpm harness start <task>            # iniciar (valida escopo e conflitos)
pnpm harness finish <task>           # finalizar (roda os gates e move para tasks/done)
pnpm harness check                   # validar estado
pnpm harness kanban --serve          # painel visual
```

## Contexto

- `context/project/overview.md` + `context/project/stack.md` — visão e stack
- `context/project/adr/` — decisões arquiteturais (ex.: ADR-006, app desktop em Electron)
- `context/project/runbook.md` — como rodar, portas, logs
- `context/features/app-desktop/ux-review.md` — revisão de UX (heurísticas de Nielsen) e andamento
- `context/modules/<módulo>/` — contexto e status de cada módulo
- `tasks/queue|active|done/` — pipeline de tasks
- `harness.json` — perfil, gates e WIP
