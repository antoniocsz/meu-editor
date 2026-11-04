# ADR-004: OpenCode como orquestrador de skills

**Data:** 2026-11-03
**Status:** accepted

## Contexto
O produto depende de agentes especialistas (roteiro, arte, thumbnail, campanha) e não queremos
reimplementar orquestração de LLM.

## Decisão
- O app usa o **OpenCode** (SDK/server) como orquestrador.
- Skills do projeto definem papéis/prompts; o app inicia sessões e consome saídas estruturadas.
- Modelos por papel: `opencode-go/glm-5.3-flash` (copy/roteiro) e
  `opencode-go/mimo-v2.6-flash` (multimodal/variações).

## Consequências
- O app não fica preso a um provider de LLM; troca de modelo é configuração.
- Precisa de contrato estável entre app e OpenCode (entrada/saída/streaming).
- Custo/latência variam por modelo; registrar `AgentRun`.
