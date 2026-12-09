# Spec: edicao-primeiro

> Fonte da verdade da feature. Task(s) referenciam esta spec via `## Feature: edicao-primeiro`.
> Criada em 2026-11-05.

## Problema

Hoje é impossível começar a trabalhar sem antes cadastrar marca → produto → campanha, porque o
schema exige a cadeia inteira (`products.brand_id`, `campaigns.product_id`, `contents.campaign_id`
todos `NOT NULL`). Isso inverte a prioridade do produto: a **edição** (a peça de conteúdo —
roteiro, thumbnail, vídeo) é o trabalho real, e a taxonomia de marketing é contexto opcional.

Consequências observadas:

- A home mostra uma escada de 4 passos de cadastro como tarefa principal; "Abrir edição" fica
  abaixo da dobra, ao lado de ações destrutivas.
- Duas barras de progresso concorrentes (`Onboarding` + `CreateWizard`) para o mesmo fluxo.
- Remover uma marca apaga em cascata produtos, campanhas e **todas as edições** vinculadas.

## Comportamento esperado

1. Criar uma edição pede **apenas título e formato**; conclui em um passo.
2. Marca, produto e campanha viram **metadados opcionais** da edição: usados para agrupar/filtrar
   e como contexto para os agentes, nunca como pré-requisito.
3. Edição pode existir sem campanha. Os vínculos podem ser atribuídos depois (na própria edição).
4. Remover marca/produto/campanha **desvincula** a edição em vez de apagá-la.
5. A home prioriza a lista de edições (status + abrir) e "Nova edição"; os cadastros de
   marca/produto/campanha saem do caminho crítico (seção secundária, recolhida).
6. `Onboarding` deixa de duplicar o wizard.

## Critérios de aceitação

- [ ] AC-1 — `POST /api/contents` aceita payload só com `title` + `format`; `campaignId` é opcional e anulável.
- [ ] AC-2 — `contents.campaign_id`, `campaigns.product_id` e `products.brand_id` aceitam `NULL` (migração v2, sem perder dados existentes).
- [ ] AC-3 — `ON DELETE` de marca/produto/campanha vira `SET NULL`: remover contexto não apaga edições.
- [ ] AC-4 — Contratos (`Content`, `ContentInput`, `Campaign`, `Product`) refletem as referências opcionais e o repositório/rotas lidam com `null` em listagem, criação e atualização.
- [ ] AC-5 — Home lista edições com título, formato, status e ação "Abrir" em destaque, mais um campo "Nova edição" (título + formato) acima da dobra.
- [ ] AC-6 — Cadastros de marca/produto/campanha disponíveis, porém em seção secundária recolhida; nenhum passo obrigatório antes de criar a edição.
- [ ] AC-7 — Testes do módulo `studio` cobrem criação sem campanha e desvínculo ao remover campanha; suíte existente continua verde.

## Fora de escopo

- Alterar o fluxo de roteiro/storyboard/thumbnail/vídeo (`writing`, `video`, `assets`).
- Renomear entidades no domínio (marca/produto/campanha continuam existindo).
- Multiusuário, permissões, publicação.
- Corrigir o layout da página de Assets (feature/task separada, sem dependência desta).
