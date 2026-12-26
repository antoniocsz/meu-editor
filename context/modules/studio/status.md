# studio — Status

## Handoff
- Feito: hierarquia opcional (task 33) — migração v2 reconstrói `products`, `campaigns` e
  `contents` com FKs anuláveis e `ON DELETE SET NULL`; contratos aceitam `null`; repositório e
  rotas normalizam `undefined` → mantém, `null` → desvincula; `POST /api/contents` conclui só com
  `title` + `format`.
- Feito: home com foco em edições (task 34) — `app/page.tsx` abre com "Nova edição" (título +
  formato, um passo) e lista de edições com formato, campanha (ou "sem campanha"), status e
  "Abrir" primário; contadores de marca/produto/campanha saíram do header; cadastros movidos para
  `<details id="contexto-marketing">` recolhido, com `create-wizard.tsx` reduzido a três forms
  independentes (marca → produto → campanha) e `onboarding.tsx` virou uma linha de dica
  descartável.
- Feito: harness em lotes paralelos (task 39) — parser de `## Escopo` passa a extrair o
  path do primeiro trecho entre crases (`` `a/b.ts` (novo) `` → `a/b.ts`) e, sem crase,
  corta anotação/texto após o path; `worktree finish` valida o escopo contra o
  `merge-base` (base móvel não acusa mais arquivos da task anterior do lote) e limpa a
  worktree com fallback `--force` → remoção manual → `git worktree prune`; o `finish` da
  task no repo principal ignora commits de outras tasks (`task-<n>`) no intervalo
  `startHead..HEAD`.
- Feito: layout de editor nas etapas da edição (task 54) — `components/edition-header.tsx`
  (breadcrumb Edições › título, formato/status, stepper e slot de ações) nas 3 etapas, todas com
  `max-w-7xl`; Thumbnail com canvas fixo à esquerda (nome + Salvar/Exportar + variações) e painel
  em abas Texto · Fundo · Gerar com IA; Vídeo com preview limitado a 58vh e fixo ao lado de
  Clipes/Legendas/Overlays/Áudio/Exportar em ≥ xl; `devIndicators: false` no Next.
- Feito: sistema visual v2 + nova home (task 55) — tokens em `globals.css` (superfícies
  #0E0E10→#2A2A30, texto em 3 níveis, âmbar só na ação, sucesso/informação/aviso/erro com fundo
  suave), cartões com raio 14, controles com 36px, Geist Mono para números; `StatusBadge`
  (ponto/check + texto); navegação "Biblioteca" e "Assistentes"; home com busca sem acento,
  filtros por status com contagem, formato em botões, "Criar e abrir" e edições em cartões;
  status passa a ser alterado no cabeçalho da edição. Referência visual: canvas
  "Meu Editor — proposta de design" (artifact JzeYXaGnES6KJSeB5VVR9d).
- Feito: editor de thumbnail v2 (task 56) — "Alterações não salvas" no cabeçalho, Ctrl+S
  salva a variação (sem duplicar quando nada mudou), confirmação ao sair por link interno ou
  ao fechar/recarregar; família por amostras na própria fonte, peso/alinhamento/posição em
  botões segmentados (`components/segmented.tsx`, radiogroup com setas); variações salvas em
  faixa de miniaturas, com a carregada marcada como "Em edição".
- Feito: editor de vídeo v2 (task 57) — linha do tempo em faixas (Vídeo, Legendas, Destaques,
  Áudio) com régua e cursor (`components/timeline/timeline-tracks.tsx`); clique na régua leva o
  player ao tempo; inspetor do item selecionado; "+ Legenda"/"+ Destaque" nascem no tempo atual;
  player com busca, mm:ss.d e atalhos Espaço/J/K/L; Renderizar no cabeçalho, renders abaixo da
  linha do tempo. "Overlay" virou "Destaque" na interface. Hook comum `lib/use-unsaved-changes.ts`
  (Ctrl+S e aviso ao sair) em vídeo e thumbnail.
- API: `/api/assets/:id/file` responde a Range (206/416) — sem isso o `<video>` não buscava
  posição e o corte de início dos clipes era ignorado no preview.
- Feito: chaves de API no app desktop (task 58) — Configurações grava OPENAI/OPENROUTER com
  `safeStorage` (`apps/desktop/src/secrets.ts`), via preload CommonJS (`preload.cts`) e IPC aceito
  só de páginas do app; salvar/remover reinicia a API na mesma porta. A página nunca recebe o
  valor, só se existe; mostra "Definida no .env" quando o serviço já está disponível pelo `.env`.
  Fora do desktop, instruções do `.env`. Textos da tela sem jargão (achado 9 em Configurações).
- Feito: avisos e desfazer (task 59) — `components/toast.tsx` (avisos globais, aria-live) e
  `lib/use-undoable-delete.ts` (some na hora, "Desfazer" por 6 s, DELETE adiado com keepalive e
  enviado ao sair da página). Desfazer em cena, variação e item da Biblioteca; confirm só para
  edição e versão de roteiro (cascata). Roteiro com carregamento e aviso nas ações.
- Feito: linguagem e motivos (task 60) — `lib/format.ts` (`plural`, tipo de arquivo legível),
  `lib/labels.ts` (nomes de modelos e assistentes, 1ª linha do erro), `errorMessage()` traduz
  sem conexão/tempo esgotado/chave recusada/limite/404/erro interno em orientação. Botões
  desabilitados dizem o motivo; "Provider/skill/agente/ok/erro/MIME/Overlay" saíram da interface.
  Painel do Roteiro mostra só as 3 últimas execuções com "Ver todas".
- Decisão: a API devolve o id do assistente também como nome; os nomes em português ficam no
  front (`SKILL_LABEL`). Assistente novo sem rótulo aparece pelo id.
- Feito: Roteiro com versão recente primeiro (task 61) — "Nova versão" no cabeçalho duplica a
  mais recente e abre a cópia em edição; formulário vazio só sem versão ("Criar versão 1");
  versões anteriores recolhidas em "Versões anteriores (N)".
- Feito: atalhos e busca rápida (task 62) — `components/command-palette.tsx` (Ctrl/⌘+K: edições
  por título e ações, setas + Enter, atalhos no rodapé; botão "Buscar" na barra lateral) e
  Ctrl/⌘+N (vai para Edições via `/?nova=1` e foca "Nova edição"). Biblioteca com busca por
  nome/tag e filtro por tipo com contagem (thumbnail conta como imagem).
- Feito: menos ícones de ajuda (task 63) — `hint` opcional em `FieldLabel`/`Field`; (i) só onde
  o termo ou a regra não é óbvia (60 → 30; thumbnail 24 → 9). "Espaçamento entre linhas" vira
  "Espaçamento" para caber na coluna.
- Feito: instalador Windows (task 64) — `pnpm desktop:dist` gera
  `apps/desktop/release/Meu-Editor-Setup-<versão>.exe` (~145 MB). Proxy `/api/*` virou route
  handler (`app/api/[...path]/route.ts`, `node:http`, streaming, sem timeout). Testado no app
  empacotado: edição, upload, skills, player com Range e render MP4.
- Feito: mídia livre do Openverse (task 70) — `modules/openverse/{client,routes}.ts`:
  `GET /api/openverse/search` (images|audio, `mature=false`, `license_type=commercial,modification`
  por padrão), `GET /api/openverse/:kind/:id/thumb` (proxy; URL montada pelo id) e `POST
  /api/openverse/import { kind, id }` — o endereço do arquivo vem do detalhe no Openverse, nunca do
  cliente; download só http/https, sem hosts locais/privados (checado a cada redirecionamento, até
  5), 50 MB, 60 s; tipo validado pelos bytes (`ALLOWED_MIMES`). Crédito em `assets.credit_json`
  (migração v4) → `Asset.credit`; Biblioteca mostra autor/licença com "Copiar crédito"; o pacote do
  render traz `credits` dos arquivos usados. Limite conhecido: o bloqueio de rede privada olha o
  nome/IP do endereço, não o IP resolvido por DNS.
- Feito: avatar e voz (task 71) — `modules/avatars/{repository,voice,routes}.ts`, migração v5
  (`avatars`, `avatar_voice_samples` com FK: apagar o arquivo tira a amostra, apagar a imagem só
  solta o vínculo, apagar o avatar mantém as gravações). `POST /api/avatars/:id/voice-samples`
  valida o tipo pelos bytes, converte com FFmpeg para WAV mono 44,1 kHz e recusa < 3 s, > 5 min
  ou volume médio < -50 dB. Página `/avatares` com gravador (sem eco/ruído/ganho automático,
  medidor, ouvir antes de salvar). Desktop libera só `media` de áudio vindo da página do editor.
  Próximo: avatar 3D (VRM) ou realista por API, se fizer falta.
- Feito: dinâmica entre os avatares (task 77) — `contracts/avatar-motion.ts` (`AVATAR_MOTION`,
  `talkSpans` junta falas com pausa < 0,8 s, `avatarMotionExpr`/`avatarMotionFilters` em `t` para o
  FFmpeg com `st`/`ld`, `avatarMotionAt` no player; teste confere que batem). Foco suavizado
  (smoothstep, 0,25 s): quem ouve em 90%, brilho −0,06 e saturação 0,8, sempre apoiado na base da
  caixa (pulo e balanço foram tirados: erguiam o avatar, mostravam o corte do busto e tremiam). Render: `eq` em `yuva444p` (mantém o alfa), `scale` com
  `eval=frame`, `overlay` apoiado na base da caixa; quem fala vem por cima numa segunda cópia
  (`enable` pelo foco, a de trás some). `narration.motion` (sem valor: liga com 2+ na tela),
  `AvatarDisplay.mirror` (`hflip`). `captionBottom` sobe a legenda (caixa e ASS `bottom`) acima dos
  avatares de baixo. Filtro em arquivo (`-filter_complex_script`). Tonho e Miih "de lado" no app
  instalado: poses em três quartos geradas no OpenRouter (Gemini), fundo verde recortado.
- Feito: vários avatares no mesmo vídeo (task 76) — `NarrationLine.avatarId` opcional (sem ele, o
  principal `narration.avatarId`; narração antiga igual) e `narration.cast` (exibição dos outros).
  `contracts/narration.ts`: `speakerOf`, `narrationSpeakers`, `displayFor` (sem ajuste, o segundo
  vai para o canto de baixo livre, do tamanho do principal), `visibleCast` e `splitSpeaker`
  ("Nome:" pelo nome inteiro ou primeira palavra, sem acento/caixa). Render: `planAvatars`, um
  input `ffconcat` e um `overlay` por avatar, boca em repouso nas falas dos outros; piscadas
  desencontradas (`blinkTimeline(..., phase)`). Avatar apagado: as falas dele voltam para o
  principal. Painel: "Quem fala" por fala, exibição por avatar, "Colar diálogo"; "Gerar todas"
  pula falas de avatar sem voz. Conferido no app (Tonho e Miih, render 25 s).
- Feito: falas pelo OpenRouter (task 75) — `contracts/speech.ts` (`AvatarVoice` provider/model/voice,
  `RECOMMENDED_SPEECH_MODELS`, `portugueseVoices` pelo nome da voz). `Avatar.voice`
  (`avatars.voice_json`, migração v8; sem valor = ElevenLabs, como antes). `openrouter-speech.ts`:
  catálogo `GET /audio/speech/models` (público, cache 1 h; clona = `input_modalities` audio com
  `references`), `POST /audio/speech` com MP3 > WAV > PCM (24 kHz, ganha cabeçalho WAV), clonagem
  stateless por `input_references` (gravações juntas, até 30 s, MP3; cache por conjunto). Rotas
  `GET /api/speech/openrouter/models` e `POST /api/avatars/:id/voice-preview` (WAV, não salva).
  Card "Serviço da voz" em Avatares, com "Jeito de falar" (`AvatarVoice.style` → `instructions`,
  só nos modelos com `supported_parameters.instructions`; sugerido `NATURAL_SPEECH_STYLE`).
  Testado com a chave real (21/12): Fish S2.1 Pro clonando, MAI Luana, Gemini 3.8 Flash TTS com
  instrução, ElevenLabs v3/v4, Qwen — todos 200 em 3–6 s. O clone copia a referência: amostra
  robótica (voz do Windows) dá clone robótico. PCM: 24 kHz, HeyGen 44,1 kHz (`pcmRateFor`).
  Referência limpa (`REFERENCE_FILTER`: highpass, afftdn, loudnorm); a gravação mais nova com
  texto lido (`avatar_voice_samples.transcript`, migração v9; o gravador manda o texto da tela) vai
  inteira com o texto como parte `text` (até 29 s: Qwen e Seed 1.5 recusam > 30 s), senão todas
  juntas até 28 s. Fish e HeyGen não recebem `instructions` (iriam entre colchetes e seriam lidas).
  Teste com a voz do criador (22/12, gravação de 18 s + texto): Fish S2.1 Pro e Fish S3 Pro soaram
  mais parecidos; uma gravação com texto saiu melhor que duas juntas.
- Feito: avatares do DiceBear (task 74) — `@dicebear/core` + `@dicebear/collection` 9 (a coleção
  pede o core 9; o 11 não casa), carregados só ao abrir a aba. `contracts/avatar-styles.ts` liga as
  bocas de 7 estilos aos formatos (A–H, X; Toon Head e Personas têm poucas bocas e repetem).
  Upload aceita `credit=dicebear:<estilo>` (campo antes do arquivo) e o servidor monta o crédito;
  `projectCredits` inclui as bocas do avatar visível, sem repetir a atribuição.
- Feito: bonequinho falando (task 73) — `packages/contracts/src/lipsync.ts` (formatos X, A–H do
  Rhubarb, `mouthAsset` com substituição, `shapeAt`, `mouthTimeline`, `avatarBox` usado no player e
  no render). `Avatar.mouths` (`avatars.mouths_json`, migração v7). `modules/lipsync`: Rhubarb 1.14
  (MIT) baixado sob demanda em `DATA_DIR/rhubarb` (tamanho + SHA-256), roda com `-r phonetic`
  (o padrão só entende inglês) e saída em arquivo; sem ele ou se falhar, boca pelo volume (12 qps,
  relativo ao p90). `GET /api/assets/:id/mouth-cues` com cache em `cache/lipsync`. Render: lista
  `ffconcat` de PNGs (duração por trecho) → `fps=30,scale` → `overlay` antes de legendas/destaques.
  Web: card "Bocas" em Avatares (bonequinho SVG → 9 PNGs no navegador, envio por boca, testar com a
  voz, baixar Rhubarb), "Mostrar o avatar" com posição/tamanho em Falas, `TalkingAvatar` no player.
  Rhubarb real só baixado e conferido (hash); a execução dele não foi testada aqui.
- Feito: falas do roteiro (task 72) — `VideoProject.narration` (avatar, volume, falas com
  áudio/início/duração/`spokenText`/origem). `modules/avatars/elevenlabs.ts` + `speech.routes.ts`:
  `POST /api/avatars/:id/speak` clona a voz uma vez (de novo quando as amostras mudam, apagando a
  antiga; `avatars.voice_clone_json`, migração v6) e gera MP3 → WAV; `POST /api/speech/recordings`
  guarda fala gravada. Render: falas com `adelay` + `amix` e `apad=whole_dur,atrim` na duração
  dos clipes (`apad` sem fim + `-shortest` falha no FFmpeg 6.1 com "No space left on device").
  Não testado com chave real da ElevenLabs (só com fetch falso).
- Feito: animação dos destaques (task 69) — `overlay.animation` opcional (`none` | `fade` |
  `rise` | `pop`; sem o campo = seco, como antes). `packages/contracts/src/overlay-motion.ts` tem as
  curvas uma vez: `overlayMotionExpr` gera expressões do FFmpeg (`alpha`, `y`, `fontsize` por quadro
  no `drawtext`) e `overlayMotionAt` faz a mesma conta no player; `overlay-motion.spec.ts` confere
  que batem. Entrada ease-out 0,3 s, saída ease-in 0,2 s (até 40%/30% da duração), Subir = 4% da
  altura, Pop = 80% → back-out. `OVERLAY_LAYOUT` deixa a geometria proporcional ao quadro (em
  1080×1920 sai idêntica ao render antigo: 56 px, margem 80, caixa 12) e o player agora mostra o
  destaque no tamanho real do MP4. Inspetor: escolha da animação com prévia (`playRange`) e
  "Ver o destaque inteiro"; destaques novos entram com Subir.
- Feito: batidas da música (task 68) — `modules/beats/detect.ts` em TypeScript puro: FFmpeg
  decodifica em float mono 22 050 Hz, fluxo espectral (FFT 1024/hop 512, log) menos média local →
  envelope; andamento por autocorrelação com preferência suave por 120 BPM; batidas por
  programação dinâmica (Ellis 2007, tightness 100) e pontas fracas cortadas. `GET
  /api/assets/:id/beats` com cache em `DATA_DIR/cache/beats/<asset>.json` (versão no arquivo) e
  uma análise por vez por asset. Web: marcas na régua e na faixa de Áudio, BPM no rótulo, `[`/`]`,
  "Terminar na batida" (clipe, respeitando a duração do vídeo) e "Começar na batida".
  Medido: trilha sintética de 104 BPM em MP3 → 103,6 BPM, 48/48 batidas, erro médio 17 ms.
- Decisão: sem librosa/Python — o algoritmo cabe em ~200 linhas e roda em <1 s para 30 s de áudio.
- Feito: legenda palavra a palavra (task 67) — `captionStyle` no projeto de vídeo (`box` |
  `highlight` | `word` + cor) e `words` opcional em cada legenda. `captionWords()` em
  `@saas/contracts` dá o tempo de cada palavra para player e render (usa a transcrição; se o texto
  mudou de número de palavras, distribui pelo tamanho; legenda movida leva as palavras junto).
  Render: `highlight`/`word` viram um ASS (`render/captions-ass.ts`, um evento por palavra) no
  filtro `subtitles` do libass, com só a Arial Bold numa pasta do job (`fontsdir`) para o
  fontconfig não varrer C:/Windows/Fonts; `box` segue no `drawtext`. Player: tempo por
  `requestAnimationFrame` durante a reprodução (o `timeupdate` dá só ~4/s), página avisada a
  cada 0,1 s. Testado com render real: quadro do MP4 igual ao player.
- Feito: legendas automáticas (task 66) — "Gerar legendas" no editor de vídeo
  (`components/timeline/auto-captions.tsx`, módulo `apps/api/src/modules/transcription`): FFmpeg
  monta o áudio dos clipes na ordem e nos trims da timeline (silêncio no clipe mudo, sem a trilha),
  o motor devolve palavras com tempo e `buildCaptions` agrupa em blocos (≤32 caracteres, ≤3 s,
  quebra em fim de frase ou pausa > 0,6 s). Motores: OpenAI `whisper-1` e whisper.cpp local
  baixado sob demanda com SHA-256 conferido. Aplica com Desfazer; não salva sozinho.
  Tempos: o whisper.cpp roda com alinhamento DTW (`-ojf -dtw <modelo> -nfa`) — sem ele as palavras
  vinham ~2 s adiantadas — e `trimToSpeech` usa o `silencedetect` do FFmpeg para tirar palavras de
  dentro dos silêncios. Testado com fala real (pt-BR): 1ª legenda em 2,25 s para fala em 2,15 s.
- Decisão: whisper.cpp em vez de WhisperX — WhisperX é Python + PyTorch (GBs no instalador);
  o whisper.cpp é um executável de ~9 MB e roda bem na CPU. Modelo `small` q5_1 (190 MB) em vez
  do `base`: muito melhor em português com tamanho parecido.
- Decisão: motor local baixado a pedido, não no instalador — quem usa só a OpenAI não carrega
  190 MB a mais.
- Feito: importar dados no desktop (task 65) — Arquivo › Importar dados de outra pasta…
  (`apps/desktop/src/data-import.ts`): para a API, move os dados atuais para backup, copia o banco
  com `VACUUM INTO` (origem `readOnly`) e as pastas, corrige `render_jobs.output_path` e sobe a
  API. Falha no meio devolve o backup.
- Decisão: importar substitui (com backup) em vez de mesclar — mesclar exigiria resolver
  conflitos de ids e de arquivos; para quem migra do repositório para o app, substituir basta.
- Decisão: instalador sem assinatura de código (SmartScreen avisa na 1ª execução); OpenCode segue
  sendo a CLI instalada na máquina, não vai no pacote.
- Pendências: nenhuma da revisão de UX (`context/features/app-desktop/ux-review.md`); o achado 10
  já estava coberto pelo inspetor do vídeo. No celular o inspetor
  fica acima da linha do tempo (selecionar um bloco não rola até ele).
- Decisões:
  - `runMigrations` desliga `PRAGMA foreign_keys` antes do `BEGIN` e restaura ao final de cada
    migração — sem isso o `DROP TABLE` das tabelas antigas cascatearia os filhos.
  - PATCH distingue `undefined` (mantém) de `null` (desvincula) para permitir remover o vínculo
    sem apagar a edição.
  - `DELETE` de marca/produto/campanha passa a desvincular (SET NULL) em vez de apagar.
  - Home: criar edição não pede taxonomia; `campaignId` nulo aparece como "sem campanha" na
    lista e o vínculo é atribuído na própria edição, fora da home.
  - Confirmações de exclusão de marca/produto/campanha descrevem o SET NULL ("ficam sem
    marca/produto/campanha", "as edições não são apagadas") em vez de prometer cascata.
  - Harness: commit de outra task é reconhecido pelo `task-<n>` no assunto do squash merge;
    commits sem número (ajuste manual) continuam contando no escopo.
  - Status da edição só muda dentro da edição (cabeçalho); na home é leitura, para evitar
    troca acidental com um clique.
  - Abas da thumbnail usam `keepMounted`: trocar de aba não descarta formulário nem upload.
  - Painel lateral usa container queries (`@container`/`@lg:`): o mesmo form da IA empilha na
    coluna de 24rem e volta a ter colunas quando o painel ocupa a largura toda (< lg).
  - Harness: a limpeza da worktree só força remoção depois do merge confirmado — gate que
    falha preserva a worktree para inspeção (sem mudança em `--keep`/`--skip-gates`).
