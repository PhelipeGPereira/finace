# Finace — Controle financeiro pessoal

Aplicação de gestão financeira pessoal: lançamentos, contas, cartões e faturas, recorrências, orçamentos, relatórios e uma **planilha editável** estilo Excel. Moeda BRL, datas e números no padrão brasileiro.

> **Status: F5 (planilha) concluída.** Fundação, núcleo financeiro, cartões/faturas, recorrências, painel e planilha prontos. Próxima fase: **F6 · Orçamentos e relatórios**.

## O que já funciona

- Cadastro, login, logout e sessão em cookie httpOnly + CSRF double-submit (Argon2id).
- `MembershipGuard`: toda requisição autenticada é validada contra o workspace (header `x-workspace-id` permitido).
- Erros no padrão `application/problem+json` com `code` estável e `requestId`.
- Health/ready (`/api/v1/health`, `/api/v1/ready`), rate limit, helmet, CORS e logs pino.
- Schema Prisma completo (12 invariantes do doc 02), primeira migration e seed de demonstração com 12 meses.
- Contas, categorias, lançamentos (filtros, busca, paginação por cursor, drawer e atalho `N`), transferências, cartões, faturas e parcelamentos.
- Recorrências com materialização idempotente, pausar/retomar e projeção no painel.
- Primeiro uso guiado (“Comece por aqui”) e textos de ajuda nas telas principais.
- Dashboard com 4 indicadores principais e outros 4 em “Ver mais”, 4 gráficos (Recharts), período global na URL (`?period=`), filtros de conta/categoria/tipo, skeletons e cache de 60 s.
- Planilha virtualizada (TanStack Table + Virtual) com 5.000 linhas no seed, colunas Data/Descrição fixas, cabeçalho e rodapé de totais fixos, edição na célula com debounce e undo, validação inline, navegação completa por teclado, copiar/colar em bloco, ordenação, busca rápida, filtros, seleção em intervalo, edição/exclusão em lote com desfazer, colunas redimensionáveis/ocultáveis persistidas por workspace e visão em lista no mobile.
- Exportação CSV/XLSX em streaming no servidor (mesma consulta e mesmos totais do rodapé — invariante I9), com 50 mil linhas em memória constante.
- Frontend com shell (sidebar, topbar com seletor de período, tema claro/escuro) e páginas de auth.
- `packages/shared`: dinheiro em centavos, datas civis, ciclos de fatura, parcelamento, recorrência, período global, `deltaFor`, `percentDelta` e contratos Zod — 77 testes (mais 13 testes no backend para exportação/planilha).
- CI: lint, typecheck, testes, build do frontend e migration + seed contra PostgreSQL 16.

## Documentação

| Doc                                                    | Conteúdo                                                              |
| ------------------------------------------------------ | --------------------------------------------------------------------- |
| [00 · Visão e escopo](docs/00-visao-e-escopo.md)       | Análise crítica, melhorias, diferenciais, MoSCoW, personas            |
| [01 · Arquitetura](docs/01-arquitetura.md)             | Stack, monorepo, camadas, API, segurança, testes, performance, deploy |
| [02 · Modelo de dados](docs/02-modelo-de-dados.md)     | ERD, entidades, regras de negócio, invariantes, índices               |
| [03 · Design system](docs/03-design-system.md)         | Tokens, layout, componentes, especificação da planilha, a11y          |
| [04 · Plano de execução](docs/04-plano-de-execucao.md) | 8 fases, critérios de aceite, cronograma, riscos                      |

## Decisões estruturantes

- **Dinheiro em centavos inteiros** (`BIGINT`) — sem erro de ponto flutuante.
- **Cartão de crédito é conta-passivo** — pagamento de fatura é transferência, nunca despesa. Elimina dupla contagem por construção.
- **Datas financeiras são civis** (`DATE`) — sem bugs de fuso horário.
- **Status "atrasado" é derivado** — nunca fica obsoleto.
- **Saldo é calculado** por uma única função (`deltaFor`) — sem coluna de saldo dessincronizada.
- **`workspaceId` desde o dia 1** — multi-usuário vira evolução, não migração.

## Como rodar

Pré-requisitos: Node.js 24+, npm 11+ e Docker.

```bash
npm install
docker compose up -d db      # PostgreSQL 16 em localhost:5433
npm run db:migrate           # aplica as migrations
npm run db:seed              # dados de demonstração
npm run dev                  # API :3333 + web :5173
```

Abra http://localhost:5173 e entre com:

- **E-mail:** `demo@finace.app`
- **Senha:** `finace@2026`

O seed cria um workspace com contas, cartão, doze meses de lançamentos (5.000 transações para exercitar a planilha virtualizada), parcelamentos, faturas, orçamentos mensais e meta. Ele é **resetável e destrutivo para o workspace demo** — nunca rode em produção.

## Scripts

| Comando                     | O que faz                           |
| --------------------------- | ----------------------------------- |
| `npm run dev`               | API + frontend em paralelo (watch)  |
| `npm run build`             | Build de shared, backend e frontend |
| `npm run typecheck`         | Typecheck de todo o monorepo        |
| `npm run lint`              | ESLint em todo o monorepo           |
| `npm test`                  | Testes do pacote compartilhado      |
| `npm run db:up` / `db:down` | Sobe/derruba o PostgreSQL local     |
| `npm run db:migrate`        | `prisma migrate dev`                |
| `npm run db:seed`           | Recria os dados de demonstração     |
| `npm run db:studio`         | Prisma Studio                       |

## Estrutura

```
backend/            API NestJS + Fastify + Prisma
frontend/           SPA React 19 + Vite + Tailwind 4 + TanStack
packages/shared/    Contratos Zod + regras de domínio puras
docs/               Planejamento
.github/workflows/  CI
```
