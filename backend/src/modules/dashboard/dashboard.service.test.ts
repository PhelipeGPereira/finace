import assert from 'node:assert/strict';
import { test } from 'vitest';
import { addDays, civil, todayCivil, type AccountDto } from '@finace/shared';
import { DashboardService } from './dashboard.service';

type Row = Record<string, unknown>;

function matches(row: object, where: Row): boolean {
  const record = row as Row;
  return Object.entries(where).every(([key, cond]) => {
    if (cond === undefined) return true;
    if (key === 'AND') return (cond as Row[]).every((child) => matches(record, child));
    if (key === 'OR') return (cond as Row[]).some((child) => matches(record, child));
    if (key === 'account') return matches((record.account ?? {}) as Row, cond as Row);

    const value = record[key] as unknown;
    if (cond === null) return value === null || value === undefined;
    if (cond instanceof Date) {
      return value instanceof Date && value.getTime() === cond.getTime();
    }
    if (typeof cond === 'object' && cond !== null) {
      return Object.entries(cond as Row).every(([op, operand]) => {
        if (op === 'gte') return (value as Date) >= (operand as Date);
        if (op === 'lte') return (value as Date) <= (operand as Date);
        if (op === 'lt') return (value as Date) < (operand as Date);
        if (op === 'in') return (operand as unknown[]).includes(value);
        if (op === 'not') return value !== operand;
        throw new Error(`Operador não suportado no mock: ${op}`);
      });
    }
    return value === cond;
  });
}

interface TxFixture {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountCents: bigint;
  date: Date;
  dueDate?: Date | null;
  paidAt?: Date | null;
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  workspaceId?: string;
  deletedAt?: Date | null;
  account?: { type: string };
}

function accountDto(
  overrides: Partial<AccountDto> & { id: string; type: AccountDto['type'] },
): AccountDto {
  return {
    name: overrides.id,
    institution: null,
    openingBalanceCents: 0,
    openingDate: '2026-01-01',
    color: null,
    icon: null,
    sortOrder: 0,
    archived: false,
    balanceCents: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

interface Fixture {
  accounts: AccountDto[];
  transactions: TxFixture[];
  categories: Array<{
    id: string;
    parentId: string | null;
    name: string;
    color: string | null;
    kind: string;
  }>;
  invoices: Array<{ id: string; totalCents: bigint; paidCents: bigint; dueDate: Date }>;
  budgets: Array<{ categoryId: string; year: number; month: number; plannedCents: bigint }>;
  rules: Array<{
    id: string;
    type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
    amountCents: bigint;
    categoryId: string | null;
    accountId: string;
    frequency: 'MONTHLY';
    interval: number;
    startDate: Date;
    endDate: Date | null;
    maxOccurrences: number | null;
  }>;
  monthlyRows: Array<{ month: string; income: bigint; expense: bigint }>;
  balanceRows: Array<{ month: string; delta: bigint }>;
}

function makeFixture(): Fixture {
  const today = todayCivil('America/Sao_Paulo');
  const salaryDate = civil(2026, 11, 5);
  const expensesDate = civil(2026, 11, 10);
  const cardDate = civil(2026, 11, 12);
  const prevDate = civil(2026, 10, 10);

  return {
    accounts: [
      accountDto({
        id: 'acc1',
        type: 'CHECKING',
        openingBalanceCents: 50000,
        openingDate: '2026-01-01',
        balanceCents: 100000,
      }),
      accountDto({
        id: 'acc2',
        type: 'SAVINGS',
        openingBalanceCents: 20000,
        openingDate: '2026-01-01',
        balanceCents: 20000,
      }),
      accountDto({
        id: 'card1',
        type: 'CREDIT_CARD',
        openingBalanceCents: 0,
        openingDate: '2026-01-01',
        balanceCents: -30000,
      }),
    ],
    categories: [
      { id: 'food', parentId: null, name: 'Alimentação', color: '#f59e0b', kind: 'EXPENSE' },
      { id: 'market', parentId: 'food', name: 'Mercado', color: '#f59e0b', kind: 'EXPENSE' },
      { id: 'transport', parentId: null, name: 'Transporte', color: '#0ea5e9', kind: 'EXPENSE' },
    ],
    transactions: [
      {
        id: 't1',
        type: 'INCOME',
        amountCents: 200000n,
        date: salaryDate,
        accountId: 'acc1',
        destinationAccountId: null,
        categoryId: null,
        account: { type: 'CHECKING' },
        workspaceId: 'w',
        deletedAt: null,
        paidAt: salaryDate,
        dueDate: null,
      },
      {
        id: 't2',
        type: 'EXPENSE',
        amountCents: 50000n,
        date: expensesDate,
        accountId: 'acc1',
        destinationAccountId: null,
        categoryId: 'market',
        account: { type: 'CHECKING' },
        workspaceId: 'w',
        deletedAt: null,
        paidAt: expensesDate,
        dueDate: expensesDate,
      },
      {
        id: 't3',
        type: 'EXPENSE',
        amountCents: 10000n,
        date: cardDate,
        accountId: 'card1',
        destinationAccountId: null,
        categoryId: 'food',
        account: { type: 'CREDIT_CARD' },
        workspaceId: 'w',
        deletedAt: null,
        paidAt: null,
        dueDate: cardDate,
      },
      {
        id: 't4',
        type: 'INCOME',
        amountCents: 100000n,
        date: prevDate,
        accountId: 'acc1',
        destinationAccountId: null,
        categoryId: null,
        account: { type: 'CHECKING' },
        workspaceId: 'w',
        deletedAt: null,
        paidAt: prevDate,
        dueDate: null,
      },
      {
        id: 't5',
        type: 'EXPENSE',
        amountCents: 60000n,
        date: prevDate,
        accountId: 'acc1',
        destinationAccountId: null,
        categoryId: 'food',
        account: { type: 'CHECKING' },
        workspaceId: 'w',
        deletedAt: null,
        paidAt: prevDate,
        dueDate: prevDate,
      },
      {
        id: 't6',
        type: 'EXPENSE',
        amountCents: 15000n,
        date: civil(2026, 11, 3),
        accountId: 'acc1',
        destinationAccountId: null,
        categoryId: 'transport',
        account: { type: 'CHECKING' },
        workspaceId: 'w',
        deletedAt: null,
        paidAt: null,
        dueDate: civil(2026, 11, 20),
      },
      {
        id: 't7',
        type: 'EXPENSE',
        amountCents: 9000n,
        date: civil(2026, 10, 3),
        accountId: 'acc1',
        destinationAccountId: null,
        categoryId: 'transport',
        account: { type: 'CHECKING' },
        workspaceId: 'w',
        deletedAt: null,
        paidAt: null,
        dueDate: civil(2026, 10, 15),
      },
      {
        id: 't8',
        type: 'TRANSFER',
        amountCents: 20000n,
        date: civil(2026, 11, 15),
        accountId: 'acc1',
        destinationAccountId: 'acc2',
        categoryId: null,
        account: { type: 'CHECKING' },
        workspaceId: 'w',
        deletedAt: null,
        paidAt: civil(2026, 11, 15),
        dueDate: null,
      },
    ],
    invoices: [
      {
        id: 'inv1',
        totalCents: 100000n,
        paidCents: 40000n,
        dueDate: addDays(today, 10),
      },
      {
        id: 'inv2',
        totalCents: 50000n,
        paidCents: 50000n,
        dueDate: addDays(today, 10),
      },
    ],
    budgets: [
      { categoryId: 'food', year: 2026, month: 11, plannedCents: 100000n },
      { categoryId: 'transport', year: 2026, month: 11, plannedCents: 20000n },
    ],
    rules: [
      {
        id: 'r1',
        type: 'INCOME',
        amountCents: 200000n,
        categoryId: null,
        accountId: 'acc1',
        frequency: 'MONTHLY',
        interval: 1,
        startDate: civil(2026, 1, 10),
        endDate: null,
        maxOccurrences: null,
      },
    ],
    monthlyRows: [
      { month: '2026-10', income: 100000n, expense: 60000n },
      { month: '2026-11', income: 200000n, expense: 75000n },
    ],
    balanceRows: [
      { month: '2025-11', delta: 10000n },
      { month: '2026-11', delta: 140000n },
    ],
  };
}

function makePrisma(fixture: Fixture) {
  const calls = { categoryFindMany: 0, queryRaw: 0 };

  const prisma = {
    category: {
      findMany: async ({ where }: { where: Row }) => {
        calls.categoryFindMany += 1;
        assert.equal(where.workspaceId, 'w');
        return fixture.categories;
      },
    },
    transaction: {
      groupBy: async ({
        by,
        where,
        _sum,
      }: {
        by: string[];
        where: Row;
        _sum?: { amountCents: true };
      }) => {
        const rows = fixture.transactions.filter((row) => matches(row, where));
        const buckets = new Map<string, bigint>();
        for (const row of rows) {
          const key = by.map((field) => String(row[field as keyof TxFixture] ?? '')).join('|');
          const amount = _sum ? row.amountCents : 1n;
          buckets.set(key, (buckets.get(key) ?? 0n) + amount);
        }
        return [...buckets.entries()].map(([key, total]) => {
          const values = key.split('|');
          return {
            ...Object.fromEntries(by.map((field, index) => [field, values[index]])),
            _sum: { amountCents: total },
          };
        });
      },
      aggregate: async ({ where, _count }: { where: Row; _count?: { _all: true } }) => {
        const rows = fixture.transactions.filter((row) => matches(row, where));
        const sum = rows.reduce((total, row) => total + row.amountCents, 0n);
        return {
          _sum: { amountCents: sum },
          ...(_count ? { _count: { _all: rows.length } } : {}),
        };
      },
    },
    invoice: {
      findMany: async () => fixture.invoices,
    },
    budget: {
      findMany: async () => fixture.budgets,
    },
    recurringRule: {
      findMany: async () => fixture.rules,
    },
    $queryRaw: async () => {
      calls.queryRaw += 1;
      return calls.queryRaw === 1 ? fixture.monthlyRows : fixture.balanceRows;
    },
  };

  return { prisma, calls };
}

function makeService(fixture: Fixture) {
  const { prisma, calls } = makePrisma(fixture);
  const accounts = {
    list: async () => ({
      items: fixture.accounts,
      totals: { assetsCents: 0, liabilitiesCents: 0, netCents: 0 },
    }),
  };
  const service = new DashboardService(prisma as never, accounts as never);
  const auth = {
    workspaceId: 'w',
    workspaceTimezone: 'America/Sao_Paulo',
  } as never;
  return { service, auth, calls };
}

test('painel: KPIs, deltas, séries e projeção para novembro/2026', async () => {
  const fixture = makeFixture();
  const { service, auth, calls } = makeService(fixture);

  const result = await service.overview(auth, { from: '2026-11-01', to: '2026-11-30' });

  assert.equal(result.regime, 'ACCRUAL');
  assert.deepEqual(result.period, { from: '2026-11-01', to: '2026-11-30' });

  // Saldos: contas comuns (100000 + 20000) e cartão (-(-30000)).
  assert.equal(result.kpis.balanceCents, 120000);
  assert.equal(result.kpis.cardDebtCents, 30000);
  assert.equal(result.kpis.patrimonyCents, 90000);

  // Competência: transferência não entra em receita/despesa.
  assert.equal(result.kpis.incomeCents, 200000);
  assert.equal(result.kpis.expenseCents, 75000);
  assert.equal(result.kpis.resultCents, 125000);

  // Pendentes até o fim do período (inclui atrasada de outubro; exclui cartão).
  assert.equal(result.kpis.pendingCents, 24000);
  assert.equal(result.kpis.pendingCount, 2);

  assert.equal(result.kpis.openInvoicesCents, 60000);
  assert.equal(result.kpis.openInvoicesCount, 1);
  assert.equal(result.kpis.upcomingDueCount, 1);
  assert.ok(result.kpis.upcomingDueCents >= 60000);

  assert.deepEqual(result.kpis.deltas.income, { previousCents: 100000, percent: 100 });
  assert.deepEqual(result.kpis.deltas.expense, { previousCents: 69000, percent: 8.7 });
  assert.deepEqual(result.kpis.deltas.result, { previousCents: 31000, percent: 303.2 });

  // 12 meses terminando em novembro/2026.
  assert.equal(result.monthly.length, 12);
  assert.equal(result.monthly[0].month, '2025-12');
  assert.equal(result.monthly.at(-1)?.month, '2026-11');
  assert.equal(result.monthly.at(-1)?.incomeCents, 200000);
  assert.equal(result.monthly.at(-1)?.expenseCents, 75000);

  // Gastos por categoria em ordem decrescente (subcategoria agregada no próprio id).
  assert.deepEqual(
    result.byCategory.map((row) => [row.name, row.amountCents]),
    [
      ['Mercado', 50000],
      ['Transporte', 15000],
      ['Alimentação', 10000],
    ],
  );

  // Evolução: 12 meses reais + 3 projetados, com âncora tracejada no último real.
  assert.equal(result.balanceEvolution.length, 15);
  assert.equal(result.projectionFrom, '2026-12');
  const anchor = result.balanceEvolution[11];
  assert.equal(anchor.month, '2026-11');
  assert.equal(anchor.balanceCents, 70000 + 10000 + 140000);
  assert.equal(anchor.projectedCents, anchor.balanceCents);
  assert.equal(result.balanceEvolution[12].month, '2026-12');
  assert.equal(result.balanceEvolution[12].balanceCents, null);
  assert.equal(result.balanceEvolution[12].projectedCents, (anchor.balanceCents ?? 0) + 200000);
  assert.equal(result.balanceEvolution[14].projectedCents, (anchor.balanceCents ?? 0) + 600000);

  // Planejado × realizado para o período.
  assert.deepEqual(result.plannedVsActual, [
    {
      categoryId: 'food',
      name: 'Alimentação',
      color: '#f59e0b',
      plannedCents: 100000,
      actualCents: 60000,
    },
    {
      categoryId: 'transport',
      name: 'Transporte',
      color: '#0ea5e9',
      plannedCents: 20000,
      actualCents: 15000,
    },
  ]);

  assert.equal(calls.queryRaw, 2);
});

test('painel: cache de 60 s evita recomputar a mesma consulta', async () => {
  const fixture = makeFixture();
  const { service, auth, calls } = makeService(fixture);
  const query = { from: '2026-11-01', to: '2026-11-30' };

  const first = await service.overview(auth, query);
  const second = await service.overview(auth, query);

  assert.equal(first, second);
  assert.equal(calls.categoryFindMany, 1);
  assert.equal(calls.queryRaw, 2);
});

test('painel: filtro por categoria inclui subcategorias', async () => {
  const fixture = makeFixture();
  const { service, auth } = makeService(fixture);

  const result = await service.overview(auth, {
    from: '2026-11-01',
    to: '2026-11-30',
    categoryId: 'food',
  });

  assert.equal(result.kpis.expenseCents, 60000);
  assert.deepEqual(
    result.byCategory.map((row) => [row.name, row.amountCents]),
    [
      ['Mercado', 50000],
      ['Alimentação', 10000],
    ],
  );
  assert.deepEqual(
    result.plannedVsActual?.map((row) => [row.name, row.actualCents]),
    [['Alimentação', 60000]],
  );
});

test('painel: filtro por tipo ignora despesas quando pede receitas', async () => {
  const fixture = makeFixture();
  const { service, auth } = makeService(fixture);

  const result = await service.overview(auth, {
    from: '2026-11-01',
    to: '2026-11-30',
    type: 'INCOME',
  });

  assert.equal(result.kpis.incomeCents, 200000);
  assert.equal(result.kpis.expenseCents, 0);
  assert.equal(result.kpis.pendingCents, 0);
  assert.deepEqual(result.byCategory, []);
  assert.equal(result.plannedVsActual, null);
});

test('painel: período invertido devolve 422 INVALID_RANGE', async () => {
  const fixture = makeFixture();
  const { service, auth } = makeService(fixture);

  await assert.rejects(
    () => service.overview(auth, { from: '2026-11-30', to: '2026-11-01' }),
    (error: { getResponse?: () => { code?: string } }) =>
      error.getResponse?.().code === 'INVALID_RANGE',
  );
});
