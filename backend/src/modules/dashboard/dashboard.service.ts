import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  addDays,
  addMonths,
  compareCivil,
  diffInDays,
  endOfMonth,
  monthKey,
  monthPeriod,
  monthsBetween,
  occurrencesBetween,
  parseCivil,
  percentDelta,
  previousPeriod,
  startOfMonth,
  toISO,
  todayCivil,
  type DashboardBalancePointDto,
  type DashboardBudgetPointDto,
  type DashboardCategorySpendDto,
  type DashboardDto,
  type DashboardMonthlyPointDto,
  type DashboardQuery,
  type CivilDate,
} from '@finace/shared';
import { PrismaService } from '../../core/prisma/prisma.module';
import type { AuthContext } from '../../core/auth/auth.types';
import { AccountsService } from '../accounts/accounts.service';

const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 200;
const UPCOMING_DAYS = 30;
const PROJECTION_MONTHS = 3;

type RawNumber = bigint | number | string;

interface MonthlyRawRow {
  month: string;
  income: RawNumber;
  expense: RawNumber;
}

interface BalanceRawRow {
  month: string;
  delta: RawNumber;
}

interface CacheEntry {
  expiresAt: number;
  value: DashboardDto;
}

interface CategoryRow {
  id: string;
  parentId: string | null;
  name: string;
  color: string | null;
  kind: string;
}

/**
 * Painel (F4).
 *
 * Regras de leitura:
 *  - **Competência**: receita/despesa do período usam `tx.date`; transferência
 *    nunca é receita nem despesa.
 *  - Saldos são derivados (saldo inicial + lançamentos vivos), iguais aos de
 *    `AccountsService`.
 *  - Os mesmos filtros de `/lancamentos` (conta, categoria com subcategorias e
 *    tipo) produzem os mesmos totais; assim o painel bate com a lista/planilha.
 *  - Cada painel agrega no banco (groupBy/aggregate ou SQL com GROUP BY); nada
 *    de carregar todos os lançamentos para somar em memória.
 *  - Resultado fica em cache por 60 s por workspace + filtros.
 */
@Injectable()
export class DashboardService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
  ) {}

  async overview(auth: AuthContext, query: DashboardQuery): Promise<DashboardDto> {
    const today = todayCivil(auth.workspaceTimezone);
    const { from, to } = resolveRange(query, today);

    const cacheKey = JSON.stringify({
      workspaceId: auth.workspaceId,
      from: toISO(from),
      to: toISO(to),
      today: toISO(today),
      accountId: query.accountId ?? null,
      categoryId: query.categoryId ?? null,
      type: query.type ?? null,
    });

    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const value = await this.build(auth, query, from, to, today);

    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value });
    return value;
  }

  private async build(
    auth: AuthContext,
    query: DashboardQuery,
    from: CivilDate,
    to: CivilDate,
    today: CivilDate,
  ): Promise<DashboardDto> {
    const { workspaceId } = auth;

    // Contas e categorias primeiro: os filtros dependem delas.
    const [accountList, categories] = await Promise.all([
      this.accounts.list(auth, { includeArchived: false }),
      this.prisma.category.findMany({
        where: { workspaceId },
        select: { id: true, parentId: true, name: true, color: true, kind: true },
      }),
    ]);

    const categoryMap = new Map(categories.map((category) => [category.id, category]));
    const descendants = buildDescendantMap(categories);
    const categoryIds = query.categoryId
      ? (descendants.get(query.categoryId) ?? new Set([query.categoryId]))
      : undefined;

    const filterAnd: Prisma.TransactionWhereInput[] = [];
    if (query.accountId) {
      // Mesmo critério de `/lancamentos`: a conta pode ser origem ou destino.
      filterAnd.push({
        OR: [{ accountId: query.accountId }, { destinationAccountId: query.accountId }],
      });
    }
    if (categoryIds) {
      filterAnd.push({ categoryId: { in: [...categoryIds] } });
    }

    const prev = previousPeriod({ kind: 'custom', from, to });
    const live = { workspaceId, deletedAt: null } as const;

    const windowEnd = endOfMonth(to);
    const windowStart = startOfMonth(addMonths(windowEnd, -11));
    const periodMonths = monthsBetween(from, to);

    const scopedAccounts = query.accountId
      ? accountList.items.filter((account) => account.id === query.accountId)
      : accountList.items;
    const cashAccounts = scopedAccounts.filter((account) => account.type !== 'CREDIT_CARD');
    const cardAccounts = scopedAccounts.filter((account) => account.type === 'CREDIT_CARD');
    const trackedAccounts = query.accountId ? scopedAccounts : cashAccounts;
    const trackedIds = trackedAccounts.map((account) => account.id);

    const expensesAllowed = !query.type || query.type === 'EXPENSE';

    const totalsQuery = (
      start: CivilDate,
      end: CivilDate,
    ): Promise<Array<{ type: string; _sum: { amountCents: bigint | null } }>> => {
      if (query.type === 'TRANSFER') return Promise.resolve([]);
      const where: Prisma.TransactionWhereInput = {
        ...live,
        date: { gte: start, lte: end },
        type: query.type ? query.type : { in: ['INCOME', 'EXPENSE'] },
        ...(filterAnd.length ? { AND: filterAnd } : {}),
      };
      return this.prisma.transaction
        .groupBy({
          by: ['type'],
          where,
          _sum: { amountCents: true },
        })
        .then((rows) =>
          rows.map((row) => ({
            type: String(row.type),
            _sum: { amountCents: row._sum.amountCents ?? null },
          })),
        );
    };

    const pendingQuery = (end: CivilDate) => {
      if (!expensesAllowed) {
        return Promise.resolve({ _sum: { amountCents: 0n }, _count: { _all: 0 } });
      }
      return this.prisma.transaction.aggregate({
        where: {
          ...live,
          type: 'EXPENSE',
          paidAt: null,
          account: { type: { not: 'CREDIT_CARD' } },
          AND: [
            { OR: [{ dueDate: { lte: end } }, { dueDate: null, date: { lte: end } }] },
            ...filterAnd,
          ],
        },
        _sum: { amountCents: true },
        _count: { _all: true },
      });
    };

    const horizon = addDays(today, UPCOMING_DAYS);

    const upcomingQuery = () => {
      if (!expensesAllowed) {
        return Promise.resolve({ _sum: { amountCents: 0n }, _count: { _all: 0 } });
      }
      return this.prisma.transaction.aggregate({
        where: {
          ...live,
          type: 'EXPENSE',
          paidAt: null,
          account: { type: { not: 'CREDIT_CARD' } },
          AND: [
            {
              OR: [
                { dueDate: { gte: today, lte: horizon } },
                { dueDate: null, date: { gte: today, lte: horizon } },
              ],
            },
            ...filterAnd,
          ],
        },
        _sum: { amountCents: true },
        _count: { _all: true },
      });
    };

    const invoicesQuery = () =>
      this.prisma.invoice.findMany({
        where: {
          creditCard: {
            account: {
              workspaceId,
              ...(query.accountId ? { id: query.accountId } : {}),
            },
          },
        },
        select: { id: true, totalCents: true, paidCents: true, dueDate: true },
      });

    const expenseByCategoryQuery = () => {
      if (!expensesAllowed) {
        return Promise.resolve(
          [] as Array<{ categoryId: string | null; _sum: { amountCents: bigint | null } }>,
        );
      }
      return this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          ...live,
          date: { gte: from, lte: to },
          type: 'EXPENSE',
          ...(filterAnd.length ? { AND: filterAnd } : {}),
        },
        _sum: { amountCents: true },
      });
    };

    const years = [...new Set(periodMonths.map((month) => month.getUTCFullYear()))];

    const budgetsQuery = () => {
      if (!expensesAllowed) return Promise.resolve([]);
      return this.prisma.budget.findMany({
        where: { workspaceId, year: { in: years } },
        select: { categoryId: true, year: true, month: true, plannedCents: true },
      });
    };

    const rulesQuery = () => {
      // Filtro de transferências não tem recorrência projetável no modelo.
      if (query.type === 'TRANSFER') return Promise.resolve([]);
      return this.prisma.recurringRule.findMany({
        where: {
          workspaceId,
          active: true,
          ...(query.type ? { type: query.type } : {}),
        },
        select: {
          id: true,
          type: true,
          amountCents: true,
          categoryId: true,
          accountId: true,
          frequency: true,
          interval: true,
          startDate: true,
          endDate: true,
          maxOccurrences: true,
        },
      });
    };

    const [
      currentTotals,
      previousTotals,
      pendingCurrent,
      pendingPrevious,
      upcomingExpenses,
      invoices,
      expenseByCategory,
      monthlyRows,
      balanceRows,
      budgets,
      recurringRules,
    ] = await Promise.all([
      totalsQuery(from, to),
      totalsQuery(prev.from, prev.to),
      pendingQuery(to),
      pendingQuery(prev.to),
      upcomingQuery(),
      invoicesQuery(),
      expenseByCategoryQuery(),
      this.loadMonthly(
        workspaceId,
        windowStart,
        windowEnd,
        query,
        categoryIds ? [...categoryIds] : undefined,
      ),
      this.loadBalanceDeltas(workspaceId, windowEnd, trackedIds),
      budgetsQuery(),
      rulesQuery(),
    ]);

    // -----------------------------------------------------------------------
    // KPIs
    // -----------------------------------------------------------------------
    const current = totalsFromGroupBy(currentTotals);
    const previous = totalsFromGroupBy(previousTotals);

    const balanceCents = sum(cashAccounts.map((account) => account.balanceCents));
    const cardDebtCents = -sum(cardAccounts.map((account) => account.balanceCents));
    const patrimonyCents = balanceCents - cardDebtCents;
    const incomeCents = current.incomeCents;
    const expenseCents = current.expenseCents;
    const resultCents = incomeCents - expenseCents;

    const pendingCents = toCents(pendingCurrent._sum.amountCents);
    const pendingCount = pendingCurrent._count._all;
    const previousPendingCents = toCents(pendingPrevious._sum.amountCents);

    const openInvoices = invoices
      .map((invoice) => Number(invoice.totalCents) - Number(invoice.paidCents))
      .filter((outstanding) => outstanding > 0);
    const openInvoicesCents = sum(openInvoices);
    const openInvoicesCount = openInvoices.length;

    const upcomingInvoices = invoices.filter(
      (invoice) =>
        Number(invoice.totalCents) - Number(invoice.paidCents) > 0 &&
        compareCivil(invoice.dueDate, today) >= 0 &&
        compareCivil(invoice.dueDate, horizon) <= 0,
    );
    const upcomingDueCents =
      toCents(upcomingExpenses._sum.amountCents) +
      sum(
        upcomingInvoices.map((invoice) => Number(invoice.totalCents) - Number(invoice.paidCents)),
      );
    const upcomingDueCount = upcomingExpenses._count._all + upcomingInvoices.length;

    const deltas: DashboardDto['kpis']['deltas'] = {
      income: percentDelta(incomeCents, previous.incomeCents),
      expense: percentDelta(expenseCents, previous.expenseCents),
      result: percentDelta(resultCents, previous.incomeCents - previous.expenseCents),
      pending: percentDelta(pendingCents, previousPendingCents),
    };

    // -----------------------------------------------------------------------
    // Gastos por categoria
    // -----------------------------------------------------------------------
    const byCategory: DashboardCategorySpendDto[] = expenseByCategory
      .map((row) => {
        const category = row.categoryId ? categoryMap.get(row.categoryId) : undefined;
        return {
          categoryId: row.categoryId,
          name: category?.name ?? 'Sem categoria',
          color: category?.color ?? null,
          amountCents: toCents(row._sum.amountCents),
        };
      })
      .filter((row) => row.amountCents > 0)
      .sort((a, b) => b.amountCents - a.amountCents || a.name.localeCompare(b.name, 'pt-BR'));

    // -----------------------------------------------------------------------
    // Série de 12 meses (receitas × despesas)
    // -----------------------------------------------------------------------
    const monthlyByKey = new Map(monthlyRows.map((row) => [row.month, row]));
    const monthly: DashboardMonthlyPointDto[] = monthsBetween(windowStart, windowEnd).map(
      (month) => {
        const key = monthKey(month);
        const row = monthlyByKey.get(key);
        return {
          month: key,
          incomeCents: row ? toCents(row.income) : 0,
          expenseCents: row ? toCents(row.expense) : 0,
        };
      },
    );

    // -----------------------------------------------------------------------
    // Evolução do saldo + projeção
    // -----------------------------------------------------------------------
    const realMonths = monthsBetween(windowStart, windowEnd);
    const deltaByMonth = new Map(balanceRows.map((row) => [row.month, toCents(row.delta)]));
    const firstKey = monthKey(realMonths[0]);
    let cumulative = 0;
    for (const [month, delta] of deltaByMonth) {
      if (month < firstKey) cumulative += delta;
    }

    const settledAccounts = trackedAccounts.map((account) => ({
      openingCents: account.openingBalanceCents,
      openingDate: parseCivil(account.openingDate),
    }));

    const balanceEvolution: DashboardBalancePointDto[] = realMonths.map((month) => {
      const key = monthKey(month);
      const monthEnd = endOfMonth(month);
      cumulative += deltaByMonth.get(key) ?? 0;
      const opened = settledAccounts
        .filter((account) => compareCivil(account.openingDate, monthEnd) <= 0)
        .reduce((total, account) => total + account.openingCents, 0);
      return { month: key, balanceCents: opened + cumulative, projectedCents: null };
    });

    const trackedSet = new Set(trackedIds);
    const projectedFrom = addMonths(startOfMonth(to), 1);
    const projectionMonths = Array.from({ length: PROJECTION_MONTHS }, (_, index) =>
      addMonths(projectedFrom, index),
    );

    const projectionDeltas: Array<{ month: string; delta: number }> = [];
    for (const month of projectionMonths) {
      const start = startOfMonth(month);
      const end = endOfMonth(month);
      let delta = 0;

      for (const rule of recurringRules) {
        // Transferência recorrente não tem conta de destino no modelo; não projeta saldo.
        if (rule.type === 'TRANSFER') continue;
        if (!trackedSet.has(rule.accountId)) continue;
        if (query.accountId && rule.accountId !== query.accountId) continue;
        if (categoryIds && (!rule.categoryId || !categoryIds.has(rule.categoryId))) continue;

        const dates = occurrencesBetween(
          {
            startDate: rule.startDate,
            frequency: rule.frequency,
            interval: rule.interval,
            endDate: rule.endDate,
            maxOccurrences: rule.maxOccurrences,
          },
          start,
          end,
        );
        if (!dates.length) continue;

        const amount = Number(rule.amountCents) * dates.length;
        delta += rule.type === 'INCOME' ? amount : -amount;
      }

      projectionDeltas.push({ month: monthKey(month), delta });
    }

    const hasProjection =
      trackedIds.length > 0 && projectionDeltas.some((entry) => entry.delta !== 0);
    let projectionFromKey: string | null = null;

    if (hasProjection) {
      const lastReal = balanceEvolution[balanceEvolution.length - 1];
      let running = lastReal.balanceCents ?? 0;
      lastReal.projectedCents = running;

      for (const entry of projectionDeltas) {
        running += entry.delta;
        balanceEvolution.push({
          month: entry.month,
          balanceCents: null,
          projectedCents: running,
        });
      }
      projectionFromKey = projectionDeltas[0]?.month ?? null;
    }

    // -----------------------------------------------------------------------
    // Planejado × realizado
    // -----------------------------------------------------------------------
    const plannedVsActual = buildPlannedVsActual({
      budgets,
      expenseByCategory,
      from,
      to,
      periodMonths,
      categories,
      categoryMap,
      descendants,
      selectedCategoryIds: categoryIds,
      enabled: expensesAllowed,
    });

    return {
      period: { from: toISO(from), to: toISO(to) },
      regime: 'ACCRUAL',
      kpis: {
        balanceCents,
        cardDebtCents,
        patrimonyCents,
        incomeCents,
        expenseCents,
        resultCents,
        pendingCents,
        pendingCount,
        openInvoicesCents,
        openInvoicesCount,
        upcomingDueCents,
        upcomingDueCount,
        deltas,
      },
      monthly,
      byCategory,
      balanceEvolution,
      projectionFrom: projectionFromKey,
      plannedVsActual,
    };
  }

  /** Uma única consulta SQL agregada por mês para o gráfico de 12 meses. */
  private loadMonthly(
    workspaceId: string,
    windowStart: CivilDate,
    windowEnd: CivilDate,
    query: DashboardQuery,
    categoryIds: string[] | undefined,
  ): Promise<MonthlyRawRow[]> {
    const conditions: Prisma.Sql[] = [
      Prisma.sql`t."workspaceId" = ${workspaceId}`,
      Prisma.sql`t."deletedAt" IS NULL`,
      Prisma.sql`t.date >= ${toISO(windowStart)}::date`,
      Prisma.sql`t.date <= ${toISO(windowEnd)}::date`,
      Prisma.sql`t.type::text IN ('INCOME', 'EXPENSE')`,
    ];
    return this.queryMonthly(conditions, query, categoryIds);
  }

  private queryMonthly(
    baseConditions: Prisma.Sql[],
    query: DashboardQuery,
    categoryIds: string[] | undefined,
  ): Promise<MonthlyRawRow[]> {
    const conditions = [...baseConditions];

    if (query.type) conditions.push(Prisma.sql`t.type::text = ${query.type}`);
    if (query.accountId) {
      conditions.push(
        Prisma.sql`(t."accountId" = ${query.accountId} OR t."destinationAccountId" = ${query.accountId})`,
      );
    }
    if (categoryIds?.length) {
      conditions.push(Prisma.sql`t."categoryId" IN (${Prisma.join(categoryIds)})`);
    }

    return this.prisma.$queryRaw<MonthlyRawRow[]>(Prisma.sql`
      SELECT to_char(t.date, 'YYYY-MM') AS month,
             COALESCE(SUM(CASE WHEN t.type::text = 'INCOME' THEN t."amountCents" ELSE 0 END), 0)::bigint AS income,
             COALESCE(SUM(CASE WHEN t.type::text = 'EXPENSE' THEN t."amountCents" ELSE 0 END), 0)::bigint AS expense
      FROM "Transaction" t
      WHERE ${Prisma.join(conditions, ' AND ')}
      GROUP BY 1
      ORDER BY 1
    `);
  }

  /** Variação mensal consolidada das contas acompanhadas, em uma consulta SQL. */
  private loadBalanceDeltas(
    workspaceId: string,
    windowEnd: CivilDate,
    trackedIds: string[],
  ): Promise<BalanceRawRow[]> {
    if (!trackedIds.length) return Promise.resolve([]);

    const ids = Prisma.join(trackedIds);
    return this.prisma.$queryRaw<BalanceRawRow[]>(Prisma.sql`
      SELECT to_char(t.date, 'YYYY-MM') AS month,
             COALESCE(SUM(
               CASE WHEN t."accountId" IN (${ids}) THEN
                 CASE t.type::text
                   WHEN 'INCOME' THEN t."amountCents"
                   WHEN 'EXPENSE' THEN -t."amountCents"
                   WHEN 'TRANSFER' THEN -t."amountCents"
                   ELSE 0
                 END
               ELSE 0 END
               + CASE WHEN t.type::text = 'TRANSFER' AND t."destinationAccountId" IN (${ids})
                      THEN t."amountCents" ELSE 0 END
             ), 0)::bigint AS delta
      FROM "Transaction" t
      WHERE t."workspaceId" = ${workspaceId}
        AND t."deletedAt" IS NULL
        AND t.date <= ${toISO(windowEnd)}::date
        AND (t."accountId" IN (${ids}) OR t."destinationAccountId" IN (${ids}))
      GROUP BY 1
      ORDER BY 1
    `);
  }
}

function resolveRange(query: DashboardQuery, today: CivilDate): { from: CivilDate; to: CivilDate } {
  const current = monthPeriod(today);
  const parsedFrom = query.from ? parseCivil(query.from) : undefined;
  const parsedTo = query.to ? parseCivil(query.to) : undefined;

  const from = parsedFrom ?? (parsedTo ? startOfMonth(parsedTo) : current.from);
  const to = parsedTo ?? (parsedFrom ? endOfMonth(parsedFrom) : current.to);

  if (compareCivil(from, to) > 0) {
    throw new UnprocessableEntityException({
      code: 'INVALID_RANGE',
      title: 'Período inválido',
      detail: 'A data inicial não pode ser posterior à data final.',
    });
  }

  return { from, to };
}

function totalsFromGroupBy(rows: Array<{ type: string; _sum: { amountCents: bigint | null } }>): {
  incomeCents: number;
  expenseCents: number;
} {
  let incomeCents = 0;
  let expenseCents = 0;

  for (const row of rows) {
    const total = toCents(row._sum.amountCents);
    if (row.type === 'INCOME') incomeCents = total;
    if (row.type === 'EXPENSE') expenseCents = total;
  }

  return { incomeCents, expenseCents };
}

function toCents(value: RawNumber | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** id → conjunto com o próprio id e todos os descendentes (subcategorias). */
function buildDescendantMap(categories: readonly CategoryRow[]): Map<string, Set<string>> {
  const childrenByParent = new Map<string, string[]>();
  for (const category of categories) {
    if (!category.parentId) continue;
    const list = childrenByParent.get(category.parentId) ?? [];
    list.push(category.id);
    childrenByParent.set(category.parentId, list);
  }

  const result = new Map<string, Set<string>>();
  const collect = (id: string, visiting: Set<string>): Set<string> => {
    const existing = result.get(id);
    if (existing) return existing;

    const set = new Set<string>([id]);
    if (visiting.has(id)) return set;
    visiting.add(id);

    for (const child of childrenByParent.get(id) ?? []) {
      for (const descendant of collect(child, visiting)) set.add(descendant);
    }

    visiting.delete(id);
    result.set(id, set);
    return set;
  };

  for (const category of categories) collect(category.id, new Set());
  return result;
}

function buildPlannedVsActual(input: {
  budgets: Array<{ categoryId: string; year: number; month: number; plannedCents: bigint }>;
  expenseByCategory: Array<{ categoryId: string | null; _sum: { amountCents: bigint | null } }>;
  from: CivilDate;
  to: CivilDate;
  periodMonths: CivilDate[];
  categories: readonly CategoryRow[];
  categoryMap: Map<string, CategoryRow>;
  descendants: Map<string, Set<string>>;
  selectedCategoryIds: Set<string> | undefined;
  enabled: boolean;
}): DashboardBudgetPointDto[] | null {
  const {
    budgets,
    expenseByCategory,
    from,
    to,
    periodMonths,
    categories,
    categoryMap,
    descendants,
    selectedCategoryIds,
    enabled,
  } = input;

  if (!enabled || budgets.length === 0) return null;

  const monthlyBudget = new Map<string, number>();
  const annualBudget = new Map<string, number>();

  for (const budget of budgets) {
    const key = `${budget.categoryId}|${budget.year}`;
    const planned = Number(budget.plannedCents);
    if (budget.month === 0) annualBudget.set(key, planned);
    else monthlyBudget.set(`${key}-${budget.month}`, planned);
  }

  const budgetCategoryIds = new Set(budgets.map((budget) => budget.categoryId));

  const actualByCategory = new Map<string, number>();
  for (const row of expenseByCategory) {
    if (!row.categoryId) continue;
    actualByCategory.set(row.categoryId, toCents(row._sum.amountCents));
  }

  const rows: DashboardBudgetPointDto[] = [];

  for (const budgetCategoryId of budgetCategoryIds) {
    const subtree = descendants.get(budgetCategoryId) ?? new Set([budgetCategoryId]);

    if (selectedCategoryIds) {
      const intersects =
        selectedCategoryIds.has(budgetCategoryId) ||
        [...subtree].some((id) => selectedCategoryIds.has(id));
      if (!intersects) continue;
    }

    let plannedCents = 0;

    for (const month of periodMonths) {
      const year = month.getUTCFullYear();
      const monthNumber = month.getUTCMonth() + 1;
      const key = `${budgetCategoryId}|${year}`;
      const monthly = monthlyBudget.get(`${key}-${monthNumber}`);
      const annual = annualBudget.get(key);
      const base =
        monthly !== undefined ? monthly : annual !== undefined ? Math.round(annual / 12) : 0;
      if (base === 0) continue;

      const monthStart = startOfMonth(month);
      const monthEnd = endOfMonth(month);
      const overlapStart = compareCivil(from, monthStart) > 0 ? from : monthStart;
      const overlapEnd = compareCivil(to, monthEnd) < 0 ? to : monthEnd;
      const coveredDays = Math.max(0, diffInDays(overlapEnd, overlapStart) + 1);
      const totalDays = diffInDays(monthEnd, monthStart) + 1;
      plannedCents +=
        coveredDays >= totalDays ? base : Math.round((base * coveredDays) / totalDays);
    }

    if (plannedCents <= 0) continue;

    let actualCents = 0;
    for (const [categoryId, value] of actualByCategory) {
      if (
        subtree.has(categoryId) &&
        (!selectedCategoryIds || selectedCategoryIds.has(categoryId))
      ) {
        actualCents += value;
      }
    }

    const category = categoryMap.get(budgetCategoryId);

    rows.push({
      categoryId: budgetCategoryId,
      name:
        category?.name ??
        categories.find((item) => item.id === budgetCategoryId)?.name ??
        'Categoria',
      color: category?.color ?? null,
      plannedCents,
      actualCents,
    });
  }

  if (rows.length === 0) return null;

  return rows.sort(
    (a, b) => b.plannedCents - a.plannedCents || a.name.localeCompare(b.name, 'pt-BR'),
  );
}
