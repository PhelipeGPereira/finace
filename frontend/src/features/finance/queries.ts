import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type {
  CategoryKind,
  DashboardQuery,
  ListTransactionsQuery,
  SpreadsheetQuery,
} from '@finace/shared';
import { api } from '@/lib/api';

/** Filtros da lista de lançamentos. `cursor` fica de fora: é estado da paginação. */
export type TransactionFilters = Omit<Partial<ListTransactionsQuery>, 'cursor' | 'limit'>;
export type DashboardFilters = Partial<DashboardQuery>;

export const financeKeys = {
  accounts: (includeArchived: boolean) => ['accounts', { includeArchived }] as const,
  statement: (accountId: string, from: string | undefined, to: string | undefined) =>
    ['accounts', accountId, 'statement', { from: from ?? null, to: to ?? null }] as const,
  categories: (kind: CategoryKind | undefined, includeArchived: boolean) =>
    ['categories', { kind: kind ?? null, includeArchived }] as const,
  tags: ['tags'] as const,
  transactions: (filters: TransactionFilters) => ['transactions', filters] as const,
  spreadsheet: (filters: Partial<SpreadsheetQuery>) => ['spreadsheet', filters] as const,
  dashboard: (filters: DashboardFilters) => ['dashboard', filters] as const,
};

export function spreadsheetQueryOptions(filters: SpreadsheetQuery) {
  return queryOptions({
    queryKey: financeKeys.spreadsheet(filters),
    queryFn: () => api.transactions.spreadsheet(filters),
    staleTime: 10_000,
    placeholderData: (previous) => previous,
  });
}

export function dashboardQueryOptions(filters: DashboardFilters) {
  return queryOptions({
    queryKey: financeKeys.dashboard(filters),
    queryFn: () => api.dashboard(filters),
    staleTime: 60_000,
  });
}

export function accountsQueryOptions(includeArchived = false) {
  return queryOptions({
    queryKey: financeKeys.accounts(includeArchived),
    queryFn: () => api.accounts.list({ includeArchived }),
    staleTime: 15_000,
  });
}

export function cardsQueryOptions() {
  return queryOptions({
    queryKey: ['cards'],
    queryFn: api.cards.list,
    staleTime: 15_000,
  });
}

export function recurringQueryOptions() {
  return queryOptions({
    queryKey: ['recurring'],
    queryFn: api.recurring.list,
    staleTime: 15_000,
  });
}

/** Verifica se o espaço já tem algum lançamento (para o primeiro uso). */
export function anyTransactionsQueryOptions() {
  return queryOptions({
    queryKey: ['transactions', 'any'],
    queryFn: () => api.transactions.list({ limit: 1 }),
    staleTime: 15_000,
  });
}

export function categoriesQueryOptions(
  query: { kind?: CategoryKind; includeArchived?: boolean } = {},
) {
  const includeArchived = query.includeArchived ?? false;
  return queryOptions({
    queryKey: financeKeys.categories(query.kind, includeArchived),
    queryFn: () => api.categories.list({ kind: query.kind, includeArchived }),
    staleTime: 60_000,
  });
}

export function tagsQueryOptions() {
  return queryOptions({
    queryKey: financeKeys.tags,
    queryFn: () => api.tags.list(),
    staleTime: 60_000,
  });
}

export function transactionsQueryOptions(filters: TransactionFilters) {
  return infiniteQueryOptions({
    queryKey: financeKeys.transactions(filters),
    queryFn: ({ pageParam }) =>
      api.transactions.list({ ...filters, cursor: pageParam ?? undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    staleTime: 10_000,
  });
}

export function statementQueryOptions(
  accountId: string,
  from: string | undefined,
  to: string | undefined,
) {
  return infiniteQueryOptions({
    queryKey: financeKeys.statement(accountId, from, to),
    queryFn: ({ pageParam }) =>
      api.accounts.statement(accountId, {
        cursor: pageParam ?? undefined,
        from,
        to,
        limit: 50,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    staleTime: 10_000,
  });
}
