# ADR-002: Next.js + Fastify + SQLite + filesystem

**Data:** 2026-11-03
**Status:** accepted

## Contexto
Precisamos de UI rica (estúdio/editor), API local e armazenamento de mídia sem infraestrutura.

## Decisão
- `apps/web` Next.js para UI (estúdio, storyboard, timeline, canvas).
- `apps/api` Fastify para domínio, jobs e integração com OpenCode/FFmpeg.
- SQLite para metadados; filesystem para assets (nada de blobs no banco).

## Consequências
- Deploy local simples; sem servidor gerenciado.
- Assets grandes exigem política de backup/limpeza (`.tmp`, lixeira).
