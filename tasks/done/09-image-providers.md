# Task: Providers de imagem (interface + manual)
## Agente: `backend`
## Módulo: `packages/modules/providers`
## Feature: studio-mvp
## Prioridade: P2
## Tipo: feat
## ACs: AC-9
## Escopo:
- `apps/api/src/modules/providers/`
- `apps/api/src/server.ts`
- `packages/contracts/src/providers.ts`
- `packages/contracts/src/index.ts`
- `apps/web/src/app/assets/`
## Depende de: [ ] `04-assets-library.md`
## O que criar:
- Interface `ImageProvider` + implementação manual (upload).
- Stubs documentados para OpenAI Images, Gemini/Imagen e ComfyUI.
## Critério de conclusão:
- [ ] provider manual funcional
- [ ] stubs com contrato e configuração
## Ao terminar: rodar `pnpm harness finish 09-image-providers.md --handoff "<resumo>"`
## Complexidade: média

## Baseline (git)
- apps/api/src/server.ts
- packages/contracts/src/index.ts
- apps/api/src/modules/providers/image-providers.ts
- apps/api/src/modules/providers/routes.ts
- packages/contracts/src/providers.ts
