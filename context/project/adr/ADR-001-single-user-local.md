# ADR-001: Ferramenta interna single-user, local-first

**Data:** 2026-11-03
**Status:** accepted

## Contexto
O produto é um estúdio pessoal de mídia. Não há clientes externos nem equipe.

## Decisão
Sem autenticação, tenancy, papéis ou multiusuário. Dados e assets ficam na máquina local.

## Consequências
- Removidos os módulos/tasks de `tenancy`, `auth`, `authorization`, `audit` do template.
- Não há isolamento por usuário; backup é responsabilidade do operador.
- Se virar multiusuário no futuro, será um novo ADR (não uma extensão silenciosa).
