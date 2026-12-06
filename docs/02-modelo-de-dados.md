# 02 — Modelo de dados e regras de negócio

> O documento mais importante do projeto. Define **quais são os fatos** e **quais invariantes nunca podem ser quebradas**.
> Arquitetura: `01-arquitetura.md` · Escopo: `00-visao-e-escopo.md`

---

## 1. Princípios

1. **Um fato = uma linha.** Compra no cartão é uma linha. Pagamento de fatura é outra. Nunca a mesma linha representando dois fatos.
2. **Sinal derivado, nunca armazenado.** Não existe coluna "negativo". O efeito é calculado pela regra do tipo.
3. **Transferência é movimento, não receita/despesa.** Não entra em DRE, não altera patrimônio.
4. **Dinheiro é inteiro de centavos.** Toda aritmética em `BIGINT`.
5. **Data financeira é civil (`DATE`).** Sem fuso. Só instantes (auditoria, `paidAt`) usam `timestamptz`.
6. **Escopo de workspace em tudo.** Toda tabela de dados tem `workspaceId`.

---

## 2. Diagrama de entidades

```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : possui
  WORKSPACE ||--o{ MEMBERSHIP : agrega
  WORKSPACE ||--o{ ACCOUNT : contem
  WORKSPACE ||--o{ CATEGORY : contem
  WORKSPACE ||--o{ TRANSACTION : contem
  WORKSPACE ||--o{ RECURRING_RULE : contem
  WORKSPACE ||--o{ BUDGET : contem
  WORKSPACE ||--o{ TAG : contem
  WORKSPACE ||--o{ IMPORT_BATCH : contem

  ACCOUNT ||--o| CREDIT_CARD : pode_ser
  CREDIT_CARD ||--o{ INVOICE : emite
  INVOICE ||--o{ TRANSACTION : agrupa

  CATEGORY ||--o{ CATEGORY : subcategoria
  CATEGORY ||--o{ TRANSACTION : classifica
  CATEGORY ||--o{ BUDGET : limita

  ACCOUNT ||--o{ TRANSACTION : origem
  ACCOUNT ||--o{ TRANSACTION : destino
  TRANSACTION ||--o{ ATTACHMENT : anexa
  TRANSACTION ||--o{ TRANSACTION_TAG : etiqueta
  TAG ||--o{ TRANSACTION_TAG : usada

  RECURRING_RULE ||--o{ TRANSACTION : gera
  IMPORT_BATCH ||--o{ TRANSACTION : importa
  TRANSACTION ||--o{ TRANSACTION : estorna
```

---

## 3. Enums

```prisma
enum AccountType   { CHECKING SAVINGS WALLET CASH INVESTMENT CREDIT_CARD }
enum TxType        { INCOME EXPENSE TRANSFER }
enum TxStatus      { PENDING PAID }              // ATRASADO é derivado, não existe coluna
enum PaymentMethod { CASH DEBIT CREDIT PIX BOLETO TRANSFER OTHER }
enum Frequency     { WEEKLY BIWEEKLY MONTHLY QUARTERLY SEMIANNUAL YEARLY }
enum InvoiceStatus { OPEN CLOSED PARTIAL PAID OVERDUE }
enum Role          { OWNER ADMIN MEMBER VIEWER }
enum ImportStatus  { STAGED REVIEWING IMPORTED FAILED }
enum GoalStatus    { ACTIVE ACHIEVED PAUSED CANCELED }
```

> `TxStatus` guarda apenas o que **é fato**: foi pago (`paidAt` preenchido) ou não. "Atrasado" é uma leitura do tempo, então é derivado: `status === PENDING && dueDate < hoje`.

---

## 4. Entidades

### 4.1 Identidade e escopo
| Tabela | Campos-chave | Notas |
|---|---|---|
| `User` | `id, email UNIQUE, passwordHash, name, locale, timezone` | — |
| `Workspace` | `id, name, currency='BRL', timezone='America/Sao_Paulo'` | Um usuário começa com 1 workspace |
| `Membership` | `userId, workspaceId, role` UNIQUE(user,workspace) | Já nasce com papéis |
| `Session` | `id, userId, tokenHash, expiresAt, lastSeenAt, ip, userAgent` | Token opaco, hash no banco |

### 4.2 Contas e cartões
| Tabela | Campos-chave | Notas |
|---|---|---|
| `Account` | `workspaceId, name, type, institution?, openingBalanceCents, openingDate, color, icon, archivedAt` | `openingBalance` é o saldo em `openingDate`; o saldo atual é derivado |
| `CreditCard` | `accountId UNIQUE, brand, last4, limitCents, closingDay 1-31, dueDay 1-31, color` | 1:1 com `Account(type=CREDIT_CARD)` |
| `Invoice` | `creditCardId, referenceMonth DATE(1º dia), closingDate, dueDate, totalCents, paidCents, status, closedAt` | Uma fatura por cartão × competência. `totalCents`/`paidCents` são cache **reconciliáveis** |

### 4.3 Classificação
| Tabela | Campos-chave | Notas |
|---|---|---|
| `Category` | `workspaceId, parentId?, name, kind(INCOME/EXPENSE), color, icon, sortOrder, archivedAt` | Máx. 2 níveis. `kind` da subcategoria é herdado |
| `Tag` | `workspaceId, name, color` UNIQUE(workspace,name) | N:N com lançamento |
| `CategorizationRule` | `workspaceId, matchField, pattern, categoryId, priority, source` | Aprendida ou manual |

### 4.4 Lançamentos
```prisma
model Transaction {
  id                  String    @id @default(uuid())
  workspaceId         String
  type                TxType
  description         String
  amountCents         BigInt    // SEMPRE positivo (> 0)
  date                DateTime  @db.Date  // competência
  dueDate             DateTime? @db.Date
  paidAt              DateTime? @db.Timestamptz(3)

  accountId           String    // origem (ou única, em receita/despesa)
  destinationAccountId String?  // apenas TRANSFER
  creditCardId        String?
  invoiceId           String?

  categoryId          String?
  paymentMethod       PaymentMethod
  notes               String?

  installmentGroupId  String?
  installmentNumber   Int?
  installmentTotal    Int?

  recurringRuleId     String?
  occurrenceKey       String?   // ex.: "2026-03"

  importBatchId       String?
  externalFingerprint String?   // dedupe de importação
  refundOfId          String?   // estorno aponta para o original

  idempotencyKey      String?
  createdById         String?
  createdAt           DateTime  @default(now())
  updatedAt           DateTime  @updatedAt
  deletedAt           DateTime?

  @@unique([recurringRuleId, occurrenceKey])
  @@unique([installmentGroupId, installmentNumber])
  @@unique([workspaceId, idempotencyKey])
  @@index([workspaceId, date])
  @@index([workspaceId, accountId, date])
  @@index([invoiceId])
  @@index([workspaceId, categoryId, date])
  @@index([workspaceId, externalFingerprint])
}
```

### 4.5 Recorrência, orçamento, metas
| Tabela | Campos-chave | Notas |
|---|---|---|
| `RecurringRule` | `workspaceId, type, description, amountCents, categoryId, accountId, frequency, interval, dayOfMonth?, weekday?, startDate, endDate?, maxOccurrences?, autoPost, nextRunAt, active` | Template + agenda |
| `Budget` | `workspaceId, categoryId, year, month, plannedCents, rollover, alertAt 80` UNIQUE(workspace,category,year,month) | `month=0` pode representar plano anual (opcional) |
| `Goal` | `workspaceId, name, targetCents, targetDate?, accountId?, color, status` | Reserva de emergência = meta com `monthsOfExpenses` |
| `GoalContribution` | `goalId, transactionId?, amountCents, date` | Aporte manual ou vinculado a transferência |

### 4.6 Importação e auditoria
| Tabela | Campos-chave | Notas |
|---|---|---|
| `ImportBatch` | `workspaceId, accountId, format, filename, columnMap JSONB, status, rowsTotal, rowsImported, rowsSkipped, errors JSONB` | Staging antes de confirmar |
| `StagedRow` | `batchId, lineNumber, raw JSONB, parsed JSONB, fingerprint, duplicateOfId?, decision` | Revisão linha a linha |
| `Attachment` | `workspaceId, transactionId?, filename, mime, sizeBytes, sha256, storageKey` | Metadado no banco, blob fora |
| `AuditLog` | `workspaceId, actorId, entity, entityId, action, diff JSONB, at` | Append-only; nunca editar/excluir |
| `IdempotencyRecord` | `workspaceId, key, endpoint, responseHash, responseBody, expiresAt` | Replay seguro de POST |
| `Setting` | `workspaceId, key, value JSONB` | Preferências (tema, densidade, regime padrão) |

---

## 5. Regras de negócio (algoritmos)

### 5.1 Delta de saldo de uma conta — a função canônica

Todo cálculo de saldo do sistema passa por esta função. Ela é a única fonte de verdade.

```ts
function deltaFor(account: Account, tx: Transaction): bigint {
  // 1. Conta de origem
  if (tx.accountId === account.id) {
    switch (tx.type) {
      case 'INCOME':   return  BigInt(tx.amountCents)
      case 'EXPENSE':  return -BigInt(tx.amountCents)
      case 'TRANSFER': return -BigInt(tx.amountCents)
    }
  }
  // 2. Conta de destino (apenas transferência)
  if (tx.type === 'TRANSFER' && tx.destinationAccountId === account.id) {
    return BigInt(tx.amountCents)
  }
  return 0n
}
```

Consequências:
- Conta normal: saldo pode ficar negativo (cheque especial) — não bloquear, mas sinalizar.
- **Conta de cartão**: compra ⇒ `−amount` ⇒ saldo negativo = **dívida**. `limiteDisponivel = limitCents + saldo` (saldo negativo subtrai).
- Transferência banco → cartão: banco `−`, cartão `+` ⇒ dívida cai. **Nenhuma despesa é criada.**
- `Σ deltaFor(todas as contas) === 0` para transferências ⇒ patrimônio preservado (teste de propriedade).

**Saldo exibido** = `openingBalanceCents + Σ deltaFor(account, tx)` para `tx.deletedAt IS NULL` e `tx.paidAt IS NOT NULL` (visão caixa) **ou** `tx.date <= hoje` (visão patrimonial/competência). A UI sempre rotula o regime.

### 5.2 Ciclo de fatura

```ts
// puro, testável, em packages/shared
function invoiceCycle(card: CreditCard, purchaseDate: Date): { referenceMonth: Date; closingDate: Date; dueDate: Date } {
  const day = purchaseDate.getDate();
  const base = startOfMonth(purchaseDate);
  const ref  = day <= card.closingDay ? base : addMonths(base, 1);

  const closing = clampDay(ref, card.closingDay);        // ex.: dia 31 em fev → 28/29
  // vencimento é o próximo dia `dueDay` APÓS o fechamento
  let due = clampDay(ref, card.dueDay);
  if (due <= closing) due = clampDay(addMonths(ref, 1), card.dueDay);

  return { referenceMonth: ref, closingDate: closing, dueDate: due };
}
```

Casos de borda que **precisam** de teste: compra no dia exato do fechamento, `closingDay=31` em fevereiro, `dueDay < closingDay`, compra no último dia do mês, ano bissexto.

Regras:
- Compra cria `Transaction(EXPENSE, accountId=cardAccount, creditCardId, invoiceId)` com a fatura do ciclo.
- **Fechar fatura**: recalcula `totalCents = Σ amountCents`, grava `closedAt`, status `CLOSED`. Compras com data posterior ao fechamento vão para a fatura seguinte (pela função acima, já garantido).
- **Pagar fatura**: cria `Transaction(TRANSFER, accountId=contaBancaria, destinationAccountId=cardAccount, amountCents)` e incrementa `paidCents`. Status: `PAID` se `paidCents >= totalCents`, `PARTIAL` se `0 < paidCents < total`, `OVERDUE` se `!paid && dueDate < hoje`.
- Fatura nunca é despesa. Nunca.

### 5.3 Parcelamento

```
total em centavos: T. N parcelas.
base  = T / N (divisão inteira)
resto = T % N
parcela[i] = base + (i < resto ? 1 : 0)      // distribui o resto nas primeiras
Σ parcela = T                                  // invariante testada
```

- Todas compartilham `installmentGroupId`.
- `date`/`dueDate` de cada parcela avançam 1 mês a partir da data da compra.
- Compra no cartão: cada parcela é atribuída à fatura do **seu próprio** mês.
- Editar/excluir o grupo pede escopo: "esta parcela" ou "todas as futuras".

### 5.4 Recorrência idempotente

```
occurrenceKey = "YYYY-MM" (mensal) | "YYYY-Www" (semanal) | "YYYY" (anual)
materializar(rule, até):
  para cada período p em [nextRunAt .. até]:
    upsert Transaction where (recurringRuleId=rule.id, occurrenceKey=p)
      com defaults do template; se já existe → não toca
```

- `@@unique([recurringRuleId, occurrenceKey])` garante idempotência **no banco**, não no código.
- `autoPost=false` gera como `PENDING` (previsto); `autoPost=true` gera `PAID` no dia.
- Editar a regra: aplica às ocorrências **futuras não pagas**; pagas ficam intactas (histórico).
- Pausar: `active=false` interrompe a geração; o que já existe permanece.

### 5.5 Status derivado

```ts
function txStatus(tx): 'PAID' | 'PENDING' | 'OVERDUE' {
  if (tx.paidAt) return 'PAID';
  if (tx.dueDate && tx.dueDate < today()) return 'OVERDUE';
  return 'PENDING';
}
```

Regra de projeção opcional: se `dueDate` é nulo, usa `date`.

### 5.6 Orçamento (planejado vs. realizado)

```
realizado(categoria, mês) =
  Σ amountCents de Transaction
  onde type = EXPENSE
    e deletedAt IS NULL
    e categoryId ∈ {categoria} ∪ descendentes
    e (regime = competência ? date ∈ mês : paidAt ∈ mês)
```

- Barra = `realizado / planned`; cor verde < 80%, âmbar 80–100%, vermelho > 100%.
- Alerta disparado quando cruza `alertAt` (default 80%) ou 100%.
- `rollover=true` soma o saldo positivo do mês anterior ao planejado do mês atual.

### 5.7 Estorno / reembolso
- Estorno **não** é despesa negativa.
- É `Transaction(INCOME, categoria = categoria original, accountId = conta do cartão, refundOfId = originalId)`.
- Efeito líquido na categoria e na fatura: correto. Em relatório de competência, receita e despesa aparecem separadas, mas o saldo de categoria fecha.

### 5.8 Projeção de saldo

```
saldoProjetado(d) = saldoAtual
  + Σ pendentes com dueDate ≤ d
  + Σ ocorrências de recorrência ainda não materializadas com data ≤ d
  + Σ parcelas futuras com vencimento ≤ d
```

Exibido como linha tracejada no gráfico de evolução, nunca somado ao "saldo real".

---

## 6. Invariantes (viram testes de propriedade)

| # | Invariante |
|---|---|
| I1 | `Σ parcelas == total da compra` (sem centavo perdido) |
| I2 | Pagar fatura cheia ⇒ `saldo(contaCartão) == 0` |
| I3 | Compra no cartão conta **exatamente uma vez** em despesas de competência |
| I4 | Pagamento de fatura **não** é despesa em nenhum relatório |
| I5 | `Σ deltaFor(conta, transferência) == 0` (patrimônio preservado) |
| I6 | Reprocessar recorrência N vezes ⇒ contagem de lançamentos invariante |
| I7 | `saldo(conta) == openingBalance + Σ deltas`, sempre |
| I8 | Excluir (soft) um lançamento remove seu efeito de saldo, relatórios e orçamento |
| I9 | Export CSV/XLSX contém os mesmos totais exibidos na tela (mesma query) |
| I10 | Importação do mesmo arquivo 2× não cria duplicatas |
| I11 | Fatura só aceita pagamento de conta que não seja ela mesma |
| I12 | Valor de lançamento é sempre `> 0`; sinal é derivado |

---

## 7. Índices e performance

- `Transaction`: `(workspaceId, date)`, `(workspaceId, accountId, date)`, `(workspaceId, categoryId, date)`, `(invoiceId)`, `(workspaceId, externalFingerprint)`, parcial `WHERE deletedAt IS NULL`.
- `Budget`: `(workspaceId, year, month)`.
- `Invoice`: `(creditCardId, referenceMonth)` UNIQUE.
- `AuditLog`: `(workspaceId, at DESC)`.
- Agregações de relatório: uma query com `GROUP BY` + `FILTER (WHERE ...)` em vez de N queries. Paginação por cursor composto `(date, id)`.

---

## 8. Seed de demonstração

Workspace `demo` com 3 meses: 2 contas, 1 cartão (fechamento dia 5, vencimento dia 12), 18 categorias, ~120 lançamentos incluindo 2 parcelamentos, 3 recorrências, 4 orçamentos, 1 meta. Usado por E2E e por demonstração local (`npm run seed`).
