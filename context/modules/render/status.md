# render — Status

## Handoff

- Feito: fila assíncrona (concorrência 1, timeout e abort), recuperação de jobs no boot, áudio por clipe + normalização do concat, validação da timeline antes de renderizar, limpeza de temporários e exports órfãos.
- Pendências: normalização/limpeza de exports antigos por retenção, fila persistida entre processos, testes com FFmpeg real no CI.
