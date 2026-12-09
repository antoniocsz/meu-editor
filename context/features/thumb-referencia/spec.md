# Spec: thumb-referencia

> Fonte da verdade da feature. Task(s) referenciam esta spec via `## Feature: thumb-referencia`.
> Criada em 2026-11-16.

## Problema

A geração de arte parte só de texto. Quando você já tem uma imagem de referência (um produto, um personagem, um
estilo), não há como mostrá-la ao agente nem ao modelo de imagem — o resultado depende de descrever em palavras algo
que já está na tela, e a imagem gerada não guarda semelhança com a referência.

## Comportamento esperado

1. No card de arte, escolher uma imagem da biblioteca **ou** enviar uma nova (que passa a ser asset do conteúdo).
2. Com referência, o `art-director` **olha** a imagem para escrever o prompt (anexo multimodal).
3. Com referência, a geração envia a imagem como `input_references` ao provider — o modelo tenta preservar o
   objeto/estilo.
4. Sem referência, tudo funciona exatamente como hoje.

## Critérios de aceitação

- [ ] AC-1 — A UI permite escolher um asset de imagem existente ou enviar um novo arquivo; o novo vira asset vinculado ao conteúdo.
- [ ] AC-2 — Com referência, o agente recebe o arquivo anexado (`opencode run --file`) e o prompt gerado considera a imagem.
- [ ] AC-3 — Com referência, a geração envia `input_references` (data URL base64) ao provider.
- [ ] AC-4 — Referência inválida (mime não-imagem, arquivo ausente ou acima do limite) devolve erro legível e não chama o provider.
- [ ] AC-5 — A UI mostra a prévia da referência, permite removê-la e avisa que analisar a imagem exige modelo multimodal.
- [ ] AC-6 — Sem referência, os fluxos de prompt e geração permanecem idênticos aos atuais.

## Fora de escopo

- Múltiplas referências por geração (o MVP usa uma).
- Máscara/inpainting e controle de força da referência.
- Resize/recompressão de imagem (sem dependência nova; vale limite de tamanho).
- Upload de referência fora do card de arte (ex.: página de Assets não muda).
