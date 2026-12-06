# 00 — Visão, análise crítica e escopo

> Documento de produto. Define **o que** será construído e **por quê**.
> Arquitetura: `01-arquitetura.md` · Dados: `02-modelo-de-dados.md` · UI: `03-design-system.md` · Execução: `04-plano-de-execucao.md`

Nome de trabalho: **Finace** (placeholder — pode ser trocado sem impacto técnico).

---

## 1. Diagnóstico da proposta

A proposta já é forte: cobre o ciclo completo (registrar → entender → planejar → projetar). O risco de um app assim **não é falta de features, é falta de confiança nos números**. Um app financeiro perde o usuário no primeiro saldo errado.

Identifiquei cinco armadilhas que, se não forem resolvidas na fundação, exigem reescrita depois:

### 1.1 Dupla contagem de cartão de crédito
Se "compra no cartão" gera despesa **e** "pagamento da fatura" também gera despesa, o mês aparece com o dobro do gasto.

**Solução:** o cartão é uma **conta-passivo**. A compra é uma despesa que sai dessa conta (saldo fica negativo = dívida). O pagamento da fatura é uma **transferência** banco → conta do cartão, e transferência **nunca** é despesa. Isso resolve o problema por construção, não por regra especial.

### 1.2 Regime de caixa vs. competência
"Gastei R$ 1.000 no cartão" e "saíram R$ 1.000 da conta" são fatos diferentes, em meses diferentes. Se o dashboard mistura os dois, todo número fica ambíguo.

**Solução:** todo relatório declara o regime. Métricas separadas e nomeadas:
- **Despesas (competência)** — quando o gasto aconteceu (inclui cartão na data da compra).
- **Saídas de caixa** — quando o dinheiro efetivamente saiu da conta (inclui pagamento de fatura, não a compra).

### 1.3 Transferência como duas linhas soltas
Duas linhas independentes (saída + entrada) abrem espaço para meia-transferência, edição assimétrica e saldo fantasma.

**Solução:** transferência é **uma linha** com conta de origem e destino. O efeito contábil é derivado de forma determinística.

### 1.4 Recorrência e parcelamento não idempotentes
Um job que roda duas vezes, ou um retry de rede, duplica a conta de luz do mês ou cria 13 parcelas.

**Solução:** parcelas e ocorrências têm **chave de idempotência única no banco** (`installmentGroupId + número`, `recurringRuleId + occurrenceKey`). Reprocessar nunca duplica.

### 1.5 Valores monetários e datas
`float` para dinheiro gera `0.30000000000000004`. `timestamp` com fuso para data de vencimento gera lançamento que "vence ontem" às 21h de Brasília.

**Solução:** dinheiro em **centavos inteiros** (`BIGINT`), datas financeiras em **DATE civil** (sem fuso), e apenas `paidAt`/auditoria em timestamptz.

---

## 2. Melhorias sobre o pedido original

| # | Melhoria | Motivo |
|---|---|---|
| 1 | `workspaceId` em todas as tabelas desde o dia 1 | "Múltiplos usuários" vira evolução, não migração dolorosa |
| 2 | Status `ATRASADO` **derivado** (`dueDate < hoje && !paidAt`), nunca gravado | Status gravado fica obsoleto sem cron e mente na tela |
| 3 | Soft delete + log de auditoria em lançamentos | Histórico financeiro não deve desaparecer silenciosamente |
| 4 | Saldo **calculado** por agregação SQL (cache só se a performance exigir) | Correção antes de otimização; elimina a classe de bug "saldo dessincronizado" |
| 5 | Importação em duas etapas: *staging* → revisão → confirmação | Importar direto no extrato é irreversível e assusta o usuário |
| 6 | Deduplicação por *fingerprint* (data + valor + memo normalizado) | Reimportar o mesmo OFX não duplica nada |
| 7 | Estorno modelado como receita vinculada (`refundOfId`) | Evita valores negativos e mantém relatório por categoria correto |
| 8 | Navegação por teclado na planilha (setas, Enter, Esc, Tab) | É o que separa "tabela com input" de "planilha de verdade" |
| 9 | `font-variant-numeric: tabular-nums` em todo valor monetário | Números alinham na vertical; percepção de qualidade sobe muito |
| 10 | Exportação **server-side** em stream | Exportar 50k linhas sem travar o navegador |

---

## 3. Diferenciais avaliados (esforço × valor)

### Alto valor, baixo custo — **entram no MVP**
- **Projeção de saldo** (30/60/90 dias) a partir de pendentes e recorrências.
- **Regras de categorização** por padrão de texto (aprende com a correção do usuário).
- **Detecção de assinaturas** (mesmo valor + mesma descrição + ~mensal → sugere "isto é recorrente").
- **Busca global ⌘K** (lançamentos, contas, categorias, ações).
- **Duplicar mês anterior** em orçamentos.
- **Comparação com média dos 3 meses** por categoria (destaque de anomalia).
- **Alerta de orçamento** (80% / 100%) no próprio app.
- **PWA instalável** com shell offline (leitura em cache).
- **Backup/restauração JSON** do workspace.

### Médio — **v0.2**
- Importação **OFX** além de CSV/XLSX.
- Anexos (comprovantes) com storage local → S3 depois.
- Conciliação assistida (Importado vs. Lançado, aprovar em lote).
- Notificações (e-mail/web push) de vencimentos.
- Metas com aportes e reserva de emergência (% de cobertura).

### Alto custo — **fora do MVP**
- Open Finance / integração bancária automática (regulação, custo, instabilidade).
- OCR de comprovante, categorização por LLM.
- Multi-moeda com câmbio histórico.
- App nativo (PWA cobre o caso de uso).

---

## 4. Escopo — MoSCoW

### Must (MVP — v0.1) · "núcleo confiável, usável todo dia"
| Módulo | Entrega |
|---|---|
| Conta & acesso | Cadastro/login, sessão segura, workspace único, onboarding |
| Contas | Banco, poupança, carteira, dinheiro, investimento; saldo inicial; saldo calculado; arquivar |
| Categorias | 2 níveis (categoria/subcategoria), tipo receita/despesa, cor e ícone |
| Lançamentos | CRUD, receita/despesa/transferência, status pago/pendente, vencimento, forma de pagamento, tags, notas, duplicar, excluir (soft) |
| Cartões | Cadastro, limite, fechamento/vencimento, compras, **fatura por ciclo**, pagamento de fatura, limite disponível |
| Parcelamento | Geração de N parcelas com vencimentos e faturas corretas |
| Recorrência | Regras (semanal/mensal/anual), geração idempotente, pausar/retomar |
| Dashboard | 8 KPIs + 4 gráficos + filtros (período, conta, categoria, tipo) |
| Planilha | Grid virtualizado, edição em célula, ordenação, filtro, busca, seleção múltipla, edição em massa, colunas visíveis, totais no rodapé, export CSV/XLSX |
| Orçamentos | Por categoria/mês, planejado vs. realizado, alerta 80%/100% |
| Relatórios | Mensal, anual, por categoria, fluxo de caixa, comparativo de períodos, export |
| Importação | CSV/XLSX com staging, mapeamento de colunas, dedupe, revisão |
| Base técnica | Dark/light, responsivo, auditoria, validação ponta a ponta, testes de domínio |

### Should (v0.2)
Metas, reserva de emergência, OFX, anexos, conciliação assistida, notificações, projeção 90 dias, backup/restore, PWA offline de leitura.

### Could (v1.0)
Multi-usuário no mesmo workspace (papéis), regras de categorização aprendidas, relatório de patrimônio com ativos, importação agendada, tema densidade "confortável/compacto".

### Won't (nesta versão)
Open Finance, multi-moeda, app nativo, OCR, folha de pagamento/IR, compartilhamento público de links.

---

## 5. Personas e fluxos-âncora

**Persona primária:** pessoa física organizada, 1–3 contas, 1–2 cartões, 60–150 lançamentos/mês. Quer saber "posso gastar quanto?" em 10 segundos.

Fluxos que **precisam** ser impecáveis (viram testes E2E):

1. **Onboarding → primeiro saldo certo**: criar conta com saldo inicial, ver saldo no dashboard.
2. **Registrar gasto no cartão → ver na fatura → pagar fatura → saldo devedor zerado, sem despesa duplicada.**
3. **Criar despesa recorrente → ver as próximas ocorrências previstas na projeção.**
4. **Editar 5 lançamentos em massa na planilha → saldo e orçamento atualizam.**
5. **Importar extrato → revisar → confirmar → nenhum duplicado.**

---

## 6. Métricas de sucesso do produto

- Tempo do login ao entendimento do mês: **< 5 s**.
- Nenhuma divergência entre saldo da tela, soma do extrato e exportação (**invariante testada**).
- Lançamento manual completo em **< 15 s** (atalho `N`).
- Edição em planilha sem salto visual (**< 16 ms** por frame de scroll com 5k linhas).
- Cobertura de testes do domínio financeiro **≥ 90%**.
