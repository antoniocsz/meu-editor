---
name: meu-editor
description: Use para montar e renderizar vídeos no Meu Editor instalado (app desktop) pela API local — avatares falando (Tonho, Miih…), conversas entre avatares, falas com voz clonada, legendas, destaques, base animada em HTML e o MP4 final. Use também quando pedirem "faz um vídeo com os avatares", "coloca no meu editor" ou "renderiza no app".
---

# Meu Editor: vídeos pela API do app instalado

O Meu Editor é o editor de vídeo do usuário (Electron + API Fastify local). Tudo o que a tela faz
passa por uma API em `http://127.0.0.1:<porta>/`. Este guia mostra como usar essa API para montar
um vídeo do começo ao fim e entregar o MP4.

Ajudantes em `scripts/` (Node 22+, sem dependências):
- `me.mjs`: acha a porta, faz GET/PUT, envia arquivos, gera legendas das falas e renderiza.
- `render-pagina.mjs`: transforma uma página HTML animada em MP4 (base animada).

Rode com `node <pasta da skill>/scripts/me.mjs …`. Nos exemplos, `ME` é esse caminho.

## Regras (não pule)
1. **Use o app instalado, não o de desenvolvimento.** Os vídeos são feitos no Meu Editor que o
   usuário instalou. Se `me.mjs porta` falhar, peça para ele abrir o app. Nunca feche o app dele.
2. **Não estrague o que já existe.** Crie um conteúdo novo para cada vídeo (ou versão). Não
   apague nem sobrescreva conteúdos, avatares ou vozes do usuário sem ele pedir.
3. **Crédito só com permissão.** Estas ações cobram no provedor:
   - `POST api/avatars/:id/speak` (ElevenLabs/OpenRouter);
   - clonar voz;
   - `POST api/image-providers/generate`.

   Antes de usar, diga quantas chamadas vai fazer e espere o "sim". Falas já geradas podem ser
   reaproveitadas de graça (o `assetId` delas).
4. **Chaves não aparecem.** As chaves ficam em Configurações, dentro do app. Nunca peça nem
   imprima chaves.
5. **Confira antes de entregar.** Extraia quadros do MP4 e olhe (seção "Conferência").

## 1. Achar o app
```bash
node $ME porta                       # ex.: http://127.0.0.1:53446/
export ME_API=http://127.0.0.1:53446/   # opcional: evita procurar de novo
```
A porta muda toda vez que o app abre. Duas portas respondem: a da tela e a da API. As duas servem
`/api/...`.

## 2. O que existe
```bash
node $ME get api/avatars             # avatares: id, name, mouths, blinkAssetId, voice, voiceSamples
node $ME get api/contents            # conteúdos (edições)
node $ME get api/contents/<id>/video # projeto de vídeo de um conteúdo
```
- **Avatar pronto para falar:** tem as bocas `A`–`F` em `mouths`. `X` é a boca em repouso; `G` e
  `H` são opcionais.
- **Avatar com voz:** tem `voice` configurada (provedor + amostras ou voz pronta).
- **Avatares "(de lado)":** versões em três quartos, desenhadas para um olhar para o outro.

## 3. Criar o conteúdo
```bash
node $ME send POST api/contents '{"title":"Tonho e Miih: <tema>","format":"video"}'   # → { id }
```

## 4. Falas (faixa "Voz")
- **Gerar com a voz do avatar** (custa crédito, regra 3):
  `node $ME send POST api/avatars/<avatarId>/speak '{"text":"..."}'` → `{ assetId, durationSeconds }`.
- **Gravação pronta** (arquivo de áudio): `POST api/speech/recordings` multipart, com `text` e
  depois `file`.
- **Reaproveitar:** copie o `assetId` e a `duration` das falas de outro conteúdo.

Cada fala do projeto:
```json
{ "id": "l1", "text": "Miih, posso te contar uma coisa?", "assetId": "<asset>", "source": "cloned",
  "avatarId": "<só se não for o avatar principal>", "start": 0.6, "duration": 5.46 }
```
- Uma fala depois da outra com 0,3 s de pausa (é o que faz o botão "Colocar em sequência").
- `avatarId` vazio (ou ausente) quer dizer o avatar principal (`narration.avatarId`).

## 5. Montar o projeto (PUT do vídeo)
`PUT api/contents/<id>/video` com o corpo abaixo (sem `contentId`/`updatedAt`):
```json
{
  "clips": [{ "id": "c1", "assetId": "<vídeo ou imagem>", "name": "base", "trimStart": 0, "trimEnd": 38, "volume": 1 }],
  "captions": [],
  "overlays": [],
  "captionStyle": { "preset": "highlight", "color": "#F5B23D" },
  "audioAssetId": null, "audioVolume": 1,
  "narration": {
    "avatarId": "<Tonho>", "volume": 1, "lines": [ ... ],
    "display": { "show": true, "position": "bottom-left", "size": 0.56 },
    "cast": [{ "avatarId": "<Miih>", "display": { "show": true, "position": "bottom-right", "size": 0.56, "mirror": false } }]
  }
}
```
Campos do projeto:
- **Arquivos:** envie com `node $ME upload arquivo.mp4` → `{ id }`, e use esse `id` como
  `assetId` do clipe.
- **Posições do avatar:** `bottom-left`, `bottom-right`, `bottom` e `center`.
  - `size` é a fração da largura do vídeo.
  - Dois avatares conversando: use 0,56 cada um, um em cada canto de baixo.
- **`mirror: true`:** vira o avatar para o outro lado, para os dois se olharem. Não use se a
  imagem já foi desenhada virada.
- **`narration.motion`:** a dinâmica entre avatares.
  - Quem fala fica na frente e maior; quem ouve recua para 90% e fica mais apagado.
  - Sem o campo, liga sozinha com 2+ avatares na tela. `false` desliga.
- **Legendas:** `node $ME legendas <id>` cria legendas a partir das falas. Cada uma tem 7
  palavras e cobre a fala inteira.
  - Estilos: `box`, `highlight` (palavra falada em destaque) e `word`.
  - Com avatar embaixo, a legenda sobe sozinha para cima das cabeças.
- **Destaques (`overlays`):** `{ id, text, start, end, position: top|center|bottom, animation: none|fade|rise|pop }`.
  - Até ~24 caracteres por destaque, senão o texto passa da largura.
  - Quebre frases longas em vários destaques seguidos.

## 6. Renderizar
```bash
node $ME render <contentId> saida.mp4          # 9:16 por padrão; também 16:9 e 1:1
```
O MP4 também fica no app, em `exports/<contentId>/`.

## 7. Base animada (fundo com elementos sincronizados às falas)
Para vídeos do VemPlanejar, siga a skill `vemplanejar-video-animado` (estilo, roteiro, CTA). Aqui
mudam só três coisas:
- **Espaço dos avatares:** com eles embaixo, todo o conteúdo fica entre y≈120 e y≈1100 (em
  1080×1920). A legenda fica logo acima das cabeças, por volta de y≈1150–1300.
- **Sincronia:** cada cena começa numa fala, e cada item entra quando a palavra é dita. Para
  achar as pausas de uma fala (o tempo do vídeo é `start` da fala + o tempo da pausa):
  ```bash
  ffmpeg -i fala.wav -af silencedetect=n=-35dB:d=0.18 -f null - 2>&1 | grep silence_
  ```
- **Render da página:** a página precisa de `window.render(frame)`, `window.SCENES` e
  `window.TOTAL`. Exemplo completo em `referencias/exemplo-base-animada.html`.
  ```bash
  node scripts/render-pagina.mjs pagina.html --png 150,330,480   # conferir quadros antes
  node scripts/render-pagina.mjs pagina.html base.mp4
  ```
  Ele usa o Chrome sem janela e o ffmpeg que vem com o Meu Editor.

Depois do render, envie `base.mp4` (`upload`) e use como clipe, com `trimEnd` igual à duração.
Para um final sem fala (pergunta e cartão da marca), deixe a base uns 4–5 s mais longa que a
última fala.

## Conferência (sempre)
```bash
ffmpeg -i saida.mp4 -vf "select='eq(n\,150)+eq(n\,480)+eq(n\,860)',scale=270:-1,tile=3x1" -frames:v 1 -vsync 0 quadros.png
```
Olhe os quadros com Read e confira:
- os avatares estão inteiros e apoiados na base, sem borda da imagem aparecendo;
- os avatares olham um para o outro;
- a legenda não cobre rosto nem elementos;
- a legenda cobre a fala inteira;
- nenhum valor quebra de linha e nada encosta nas bordas.

## Problemas já vistos
- **Legenda cobrindo o rosto:** o editor já sobe a legenda. Se ainda acontecer, confira se o
  avatar está numa posição de baixo.
- **Avatares olhando para o mesmo lado:** use `mirror` num deles ou os avatares "(de lado)".
- **Avatar pequeno ou baixo demais:** `size` 0,56 com dois avatares e 0,45–0,6 com um.
- **Texto do destaque saindo da tela:** quebre em pedaços de até 24 caracteres.
- **`me.mjs porta` não acha nada:** o app está fechado, ou é a versão de desenvolvimento. Nesse
  caso, passe `ME_API`.
