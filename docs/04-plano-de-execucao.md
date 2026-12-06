# 04 — Plano de execução

> Fases independentes e entregáveis. Cada fase termina com algo **usável e testado**, nunca com "meio módulo".
> Escopo: `00-visao-e-escopo.md` · Arquitetura: `01-arquitetura.md` · Dados: `02-modelo-de-dados.md` · UI: `03-design-system.md`

---

## 1. Definition of Done (vale para todo módulo)

Um módulo só é considerado pronto quando:

- [ ] Regras de domínio isoladas em `packages/shared` e cobertas por teste (unidade + propriedade).
- [ ] Validação Zod compartilhada entre API e formulário (sem contrato duplicado).
- [ ] Testes de integração da API com PostgreSQL real (Testcontainers).
- [ ] Estados de tela: *loading* (skeleton), *empty*, *error*, *sucesso*.
- [ ] Responsivo (≥ 375 px) e navegável por teclado.
- [ ] Dark e light conferidos.
- [ ] Nenhum valor monetário em `number` fracionário; nenhuma data de negócio com fuso.
- [ ] `audit log` gravado em criação/edição/exclusão.
- [ ] Sem `any`, sem `TODO` órfão, sem `console.log`.
- [ ] `typecheck`, `lint` e testes verdes no CI.

---

## 2. Fases

### F0 · Fundação — *2–3 dias*
**Objetivo:** o esqueleto que impede retrabalho.

- Monorepo (npm workspaces), tsconfig base, ESLint/Prettier, CI.
- `docker-compose` com PostgreSQL 16 + healthcheck.
- Prisma: schema completo das entidades do doc 02, primeira migration, seed.
- Env validado no boot; logger pino com `request-id`; filtro global de erro (`problem+json`).
- Auth: registro, login, logout, sessão em cookie, Argon2id, guards, `MembershipGuard`.
- Frontend: Vite + React + Router + Query + Tailwind + shadcn; tokens de cor/tipografia; shell (sidebar, topbar, tema); `MoneyText`, `Button`, `Input`, `Dialog`, `Drawer`, `Toast`.
- `packages/shared`: `money` (centavos, parse/format pt-BR), `dates` (civil, `clampDay`, `addMonths`), `deltaFor`, schemas base.

**Aceite:** cadastro → login → dashboard vazio com layout final → `/health` e `/ready` ok → CI verde.

---

### F1 · Núcleo financeiro — *4–5 dias*
**Objetivo:** registrar dinheiro de forma correta.

- Contas: CRUD, saldo inicial, arquivar, extrato paginado, saldo calculado.
- Categorias: árvore de 2 níveis, seed de categorias pt-BR, arquivar.
- Lançamentos: CRUD, receita/despesa, pago/pendente, vencimento, forma de pagamento, tags, notas, duplicar, soft delete + undo.
- Transferência de linha única (com validações I5, I11).
- Lista de lançamentos: tabela densa, filtros (período/conta/categoria/tipo/status), busca, paginação por cursor.
- Drawer de criação/edição com atalho `N`.
- Testes de propriedade: I5, I7, I8, I12.

**Aceite:** criar conta com saldo R$ 1.000, lançar despesa de R$ 250 e transferência de R$ 100 → saldo R$ 750 em ambas as contas corretamente; excluir devolve R$ 1.000; totais da lista batem com o extrato.

---

### F2 · Cartões e faturas — *3–4 dias*
**Objetivo:** o módulo onde a maioria dos apps erra.

- Cadastro de cartão (limite, fechamento, vencimento) vinculado à conta-passivo.
- `invoiceCycle()` puro + testes de borda (dia 31, fevereiro, `dueDay < closingDay`).
- Compra no cartão com atribuição automática de fatura; limite disponível.
- Fatura: listagem por ano, detalhe, fechamento, status (OPEN/CLOSED/PARTIAL/PAID/OVERDUE).
- Pagamento de fatura como transferência; pagamento parcial; pagamento a mais sinalizado.
- **Parcelamento**: geração N parcelas, distribuição de centavos, faturas futuras.
- Estorno vinculado.
- Testes: I1, I2, I3, I4.

**Aceite:** compra de R$ 1.000 em 3× → 3 parcelas (333,33 / 333,33 / 333,34) em 3 faturas; pagar a fatura → dívida zera; despesa aparece **uma vez** em competência e **zero** em pagamento de fatura.

---

### F3 · Recorrências — *2 dias*
- CRUD de regras (semanal, quinzenal, mensal, trimestral, semestral, anual).
- Materialização idempotente por `occurrenceKey` + job diário no boot.
- Pausar/retomar, "pular este mês", editar futuras sem tocar no histórico.
- Detecção de assinatura: heurística sobre histórico e sugestão "tornar recorrente".
- Teste I6.

**Aceite:** regra mensal materializada 3× no mesmo dia gera exatamente 1 lançamento por competência; pausar não apaga o passado.

---

### F4 · Dashboard — *3 dias*
- 8 KPIs: saldo total disponível, receitas do mês, despesas do mês (competência), resultado, despesas pendentes, faturas abertas, próximos vencimentos, patrimônio.
- 4 gráficos: receitas×despesas (12 m), gastos por categoria, evolução do saldo (+projeção), planejado×realizado.
- Filtro global de período na URL; filtros de conta/categoria/tipo.
- Layout responsivo, skeletons, "ver detalhe" que leva à lista já filtrada.
- Uma query agregada por painel (SQL), cache de 60 s.

**Aceite:** números do dashboard idênticos aos relatórios e à planilha para o mesmo filtro; p95 < 400 ms com seed de 12 meses.

---

### F5 · Planilha — *4 dias*
- Grid virtualizado (TanStack Table + react-virtual), colunas sticky, cabeçalho e rodapé fixos.
- Edição em célula com máscara BRL e data, validação inline, optimistic + undo.
- Navegação por teclado completa (tabela de teclas do doc 03).
- Ordenação, filtros por coluna, busca rápida.
- Seleção múltipla + edição em massa + exclusão em lote.
- Mostrar/ocultar colunas (persistido), largura arrastável.
- Totais no rodapé do conjunto filtrado.
- Export CSV e XLSX server-side (stream).
- Destaques visuais de receita/despesa/pendente/atrasado.

**Aceite:** 5.000 linhas do seed com scroll a 60 fps; editar célula reflete em saldo e orçamento após invalidação; export contém os mesmos totais do rodapé (I9).

---

### F6 · Orçamentos e relatórios — *3–4 dias*
- Orçamento por categoria/mês, planejado vs. realizado (inclui subcategorias), barra e alertas 80/100%.
- "Duplicar mês anterior", "aplicar sugestão (média 3 meses)", *rollover*.
- Relatórios: mensal, anual, por categoria (com árvore), fluxo de caixa, comparativo entre períodos, evolução de receitas/despesas.
- Export CSV/XLSX/PDF (PDF via impressão estilizada no v1).
- Indicação de categoria acima da média.

**Aceite:** trocar um lançamento de categoria atualiza orçamento e relatório de forma consistente; comparativo respeita regime selecionado.

---

### F7 · Importação, busca e polimento — *3 dias*
- Importação CSV/XLSX: upload → mapeamento de colunas → staging → dedupe por fingerprint → revisão linha a linha → confirmação transacional.
- Regras de categorização aplicadas na importação.
- Busca global ⌘K (lançamentos, contas, categorias, ações).
- PWA instalável + shell offline de leitura.
- Backup/restauração JSON do workspace.
- Auditoria de acessibilidade (axe), ajustes de contraste, foco e teclado.
- E2E dos 5 fluxos-âncora; revisão de performance.

**Aceite:** importar o mesmo arquivo 2× não duplica (I10); Lighthouse ≥ 95 em acessibilidade; os 5 E2E verdes.

---

## 3. Cronograma

| Fase | Duração | Acumulado |
|---|---|---|
| F0 Fundação | 3 d | 3 d |
| F1 Núcleo | 5 d | 8 d |
| F2 Cartões | 4 d | 12 d |
| F3 Recorrências | 2 d | 14 d |
| F4 Dashboard | 3 d | 17 d |
| F5 Planilha | 4 d | 21 d |
| F6 Orçamentos/Relatórios | 4 d | 25 d |
| F7 Importação/Polimento | 3 d | **28 d** |

MVP em **~28 dias de desenvolvimento**, entregável em incrementos utilizáveis a partir da F1.

---

## 4. Riscos e mitigação

| Risco | Impacto | Mitigação |
|---|---|---|
| Dupla contagem de cartão | Crítico | Modelo de conta-passivo (ADR-1) + testes I2/I3/I4 desde a F2 |
| Arredondamento de parcelas | Alto | Algoritmo de distribuição de resto + teste de propriedade I1 |
| Saldo divergente entre telas | Crítico | Função `deltaFor` única; relatórios e export usam a mesma query |
| Fuso horário em vencimentos | Alto | `DATE` civil; proibido `new Date('2026-11-30')` sem parser próprio |
| Recorrência duplicada | Alto | `UNIQUE(recurringRuleId, occurrenceKey)` no banco |
| Planilha lenta com volume | Médio | Virtualização desde o primeiro commit + teste com 5k linhas na F5 |
| Escopo inflando (metas, OFX, multi-user) | Médio | MoSCoW travado; `Should`/`Could` só após F7 |
| Migração para multi-usuário | Médio | `workspaceId` e `Membership` desde a primeira migration |

---

## 5. Próximos passos após aprovação

1. Confirmar as 4 decisões abertas (stack, banco, perfil de uso, direção visual).
2. Executar **F0** e mostrar o shell navegável com login funcionando.
3. Seguir fase a fase, com revisão ao fim de cada uma antes de avançar.
