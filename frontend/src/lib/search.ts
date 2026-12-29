import {
  TX_TYPES,
  type DashboardQuery,
  type SpreadsheetSort,
  type TxStatusDerived,
  type TxType,
} from '@finace/shared';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PERIOD_RE = /^(\d{4}-\d{2}|\d{4}-Q[1-4]|\d{4}|\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2})$/;
const STATUSES: readonly TxStatusDerived[] = ['PAID', 'PENDING', 'OVERDUE'];
const SPREADSHEET_SORTS: readonly SpreadsheetSort[] = [
  'date',
  'amount',
  'description',
  'account',
  'category',
  'type',
  'createdAt',
];
const DIRECTIONS = ['asc', 'desc'] as const;

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function date(value: unknown): string | undefined {
  const raw = text(value);
  return raw && DATE_RE.test(raw) ? raw : undefined;
}

function type(value: unknown): TxType | undefined {
  const raw = text(value);
  return raw && (TX_TYPES as readonly string[]).includes(raw) ? (raw as TxType) : undefined;
}

function status(value: unknown): TxStatusDerived | undefined {
  const raw = text(value);
  return raw && (STATUSES as readonly string[]).includes(raw)
    ? (raw as TxStatusDerived)
    : undefined;
}

function period(value: unknown): string | undefined {
  const raw = text(value);
  return raw && PERIOD_RE.test(raw) ? raw : undefined;
}

export interface DashboardSearch {
  period?: string;
  accountId?: string;
  categoryId?: string;
  type?: TxType;
}

export interface TransactionsSearch extends DashboardSearch {
  from?: string;
  to?: string;
  status?: TxStatusDerived;
  q?: string;
  /** `1` abre o formulário de novo lançamento ao chegar na página. */
  novo?: string;
}

export interface SpreadsheetSearch extends TransactionsSearch {
  sort?: SpreadsheetSort;
  direction?: 'asc' | 'desc';
}

/** Valida `?period=&accountId=&categoryId=&type=` do painel. */
export function validateDashboardSearch(search: Record<string, unknown>): DashboardSearch {
  return {
    period: period(search.period),
    accountId: text(search.accountId),
    categoryId: text(search.categoryId),
    type: type(search.type),
  };
}

/** Valida a busca completa de `/lancamentos`, usada também pelos links do painel. */
export function validateTransactionsSearch(search: Record<string, unknown>): TransactionsSearch {
  return {
    period: period(search.period),
    from: date(search.from),
    to: date(search.to),
    accountId: text(search.accountId),
    categoryId: text(search.categoryId),
    type: type(search.type),
    status: status(search.status),
    q: text(search.q),
    novo: text(search.novo) === '1' ? '1' : undefined,
  };
}

/** Valida a busca da planilha, incluindo ordenação no servidor. */
export function validateSpreadsheetSearch(search: Record<string, unknown>): SpreadsheetSearch {
  const base = validateTransactionsSearch(search);
  const sortRaw = text(search.sort);
  const directionRaw = text(search.direction);
  const sort =
    sortRaw && (SPREADSHEET_SORTS as readonly string[]).includes(sortRaw)
      ? (sortRaw as SpreadsheetSort)
      : undefined;
  const direction =
    directionRaw && (DIRECTIONS as readonly string[]).includes(directionRaw)
      ? (directionRaw as 'asc' | 'desc')
      : undefined;
  return { ...base, sort, direction };
}

/** Monta o destino `search` de `/lancamentos` a partir dos filtros do painel. */
export function transactionsSearchFor(
  query: Partial<DashboardQuery>,
  extra: { status?: TxStatusDerived; q?: string } = {},
): TransactionsSearch {
  return {
    from: query.from,
    to: query.to,
    accountId: query.accountId,
    categoryId: query.categoryId,
    type: query.type,
    ...extra,
  };
}
