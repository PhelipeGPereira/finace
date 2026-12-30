import type {
  AccountDto,
  AccountListResponse,
  AccountStatementQuery,
  BulkDeleteResultDto,
  BulkRestoreResultDto,
  BulkRestoreSnapshotInput,
  BulkRestoreSnapshotResultDto,
  BulkUpdateResultDto,
  BulkUpdateTransactionsInput,
  CardDto,
  CreateCardInput,
  CreateGoalInput,
  GoalDto,
  GoalEntryInput,
  DashboardDto,
  DashboardQuery,
  CreateRecurringRuleInput,
  UpdateRecurringRuleInput,
  Frequency,
  InvoiceSummaryDto,
  ApiProblem,
  AuthResponse,
  CategoryDto,
  CategoryListResponse,
  CreateAccountInput,
  CreateCategoryInput,
  CreateTransactionInput,
  DuplicateTransactionInput,
  EnsureTagsInput,
  ExportTransactionsQuery,
  ListCategoriesQuery,
  ListTagsQuery,
  ListTransactionsQuery,
  LoginInput,
  RegisterInput,
  SpreadsheetQuery,
  SpreadsheetResponse,
  StatementResponse,
  TagDto,
  TransactionDto,
  TransactionListResponse,
  UpdateAccountInput,
  UpdateCategoryInput,
  UpdateCardInput,
  UpdateTransactionInput,
} from '@finace/shared';

const API_BASE = '/api/v1';
const CSRF_COOKIE = 'finace_csrf';

export class ApiError extends Error {
  readonly status: number;
  readonly problem: ApiProblem;

  constructor(problem: ApiProblem, status: number) {
    super(problem.title || 'Erro inesperado');
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
  }

  get code(): string {
    return this.problem.code;
  }

  /** Erros de validação por campo, prontos para `setError` do react-hook-form. */
  fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const issue of this.problem.errors ?? []) {
      if (issue.path && !(issue.path in result)) result[issue.path] = issue.message;
    }
    return result;
  }
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

function readCsrfToken(): string | undefined {
  const entry = document.cookie.split('; ').find((row) => row.startsWith(`${CSRF_COOKIE}=`));
  if (!entry) return undefined;
  return decodeURIComponent(entry.slice(CSRF_COOKIE.length + 1));
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);

  if (init.body !== undefined && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  if (!SAFE_METHODS.has(method)) {
    const token = readCsrfToken();
    if (token) headers.set('x-csrf-token', token);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    method,
    headers,
    credentials: 'same-origin',
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('json') ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const problem: ApiProblem =
      payload && typeof payload === 'object'
        ? (payload as ApiProblem)
        : {
            type: 'about:blank',
            title: 'Falha de comunicação com o servidor',
            status: response.status,
            code: 'NETWORK_ERROR',
          };

    // Credencial errada no login/troca de senha não é "sessão expirada":
    // o formulário trata o 401 localmente.
    const isCredentialCheck = path === '/auth/login' || path === '/auth/register';
    if (response.status === 401 && !isCredentialCheck) {
      window.dispatchEvent(new Event('finace:unauthorized'));
    }

    throw new ApiError(problem, response.status);
  }

  return payload as T;
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

type QueryValue = string | number | boolean | readonly string[] | undefined | null;

/**
 * Serializa filtros para query string.
 *
 * Arrays viram parâmetros repetidos (`accountId=a&accountId=b`), que é o que o
 * Zod do servidor espera. Valores `undefined`/`null` e strings vazias somem.
 */
function queryString(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value === '') continue;
    if (Array.isArray(value)) {
      for (const item of value) search.append(key, item);
    } else {
      search.append(key, String(value));
    }
  }

  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  auth: {
    register: (input: RegisterInput) =>
      request<AuthResponse>('/auth/register', { method: 'POST', body: jsonBody(input) }),
    login: (input: LoginInput) =>
      request<AuthResponse>('/auth/login', { method: 'POST', body: jsonBody(input) }),
    logout: () => request<void>('/auth/logout', { method: 'POST' }),
    me: () => request<AuthResponse>('/auth/me'),
  },
  system: {
    health: () => request<{ status: string; uptime: number }>('/health'),
    ready: () => request<{ status: string; database: boolean }>('/ready'),
  },
  accounts: {
    list: (query: { includeArchived?: boolean } = {}) =>
      request<AccountListResponse>(
        `/accounts${queryString({ includeArchived: query.includeArchived })}`,
      ),
    get: (id: string) => request<AccountDto>(`/accounts/${id}`),
    create: (input: CreateAccountInput) =>
      request<AccountDto>('/accounts', { method: 'POST', body: jsonBody(input) }),
    update: (id: string, input: UpdateAccountInput) =>
      request<AccountDto>(`/accounts/${id}`, { method: 'PATCH', body: jsonBody(input) }),
    archive: (id: string) => request<AccountDto>(`/accounts/${id}/archive`, { method: 'POST' }),
    unarchive: (id: string) =>
      request<AccountDto>(`/accounts/${id}`, {
        method: 'PATCH',
        body: jsonBody({ archived: false }),
      }),
    statement: (id: string, query: Partial<AccountStatementQuery> = {}) =>
      request<StatementResponse>(
        `/accounts/${id}/statement${queryString({
          cursor: query.cursor,
          limit: query.limit,
          from: query.from,
          to: query.to,
        })}`,
      ),
  },
  cards: {
    list: () => request<CardDto[]>('/cards'),
    update: (id: string, input: UpdateCardInput) =>
      request<CardDto>(`/cards/${id}`, { method: 'PATCH', body: jsonBody(input) }),
    archive: (id: string) => request<{ id: string }>(`/cards/${id}/archive`, { method: 'POST' }),
    invoices: (id: string) => request<InvoiceSummaryDto[]>(`/cards/${id}/invoices`),
    create: (input: CreateCardInput) =>
      request<CardDto>('/cards', { method: 'POST', body: jsonBody(input) }),
  },
  recurring: {
    list: () =>
      request<
        {
          id: string;
          description: string;
          amountCents: number;
          frequency: Frequency;
          active: boolean;
          nextDate: string | null;
        }[]
      >('/recurring'),
    update: (id: string, input: UpdateRecurringRuleInput) =>
      request<{ ok: true }>(`/recurring/${id}`, { method: 'PATCH', body: jsonBody(input) }),
    remove: (id: string) => request<{ ok: true }>(`/recurring/${id}`, { method: 'DELETE' }),
    create: (input: CreateRecurringRuleInput) =>
      request<{ ok: true }>('/recurring', { method: 'POST', body: jsonBody(input) }),
    setActive: (id: string, active: boolean) =>
      request<{ ok: true }>(`/recurring/${id}/${active ? 'resume' : 'pause'}`, { method: 'POST' }),
  },
  dashboard: (query: Partial<DashboardQuery> = {}) =>
    request<DashboardDto>(
      `/dashboard${queryString({
        from: query.from,
        to: query.to,
        accountId: query.accountId,
        categoryId: query.categoryId,
        type: query.type,
      })}`,
    ),
  goals: {
    list: () => request<GoalDto[]>('/goals'),
    create: (input: CreateGoalInput) =>
      request<{ ok: true }>('/goals', { method: 'POST', body: jsonBody(input) }),
    addEntry: (id: string, input: GoalEntryInput) =>
      request<{ ok: true }>(`/goals/${id}/entries`, { method: 'POST', body: jsonBody(input) }),
    remove: (id: string) => request<{ ok: true }>(`/goals/${id}`, { method: 'DELETE' }),
  },
  categories: {
    list: (query: Partial<ListCategoriesQuery> = {}) =>
      request<CategoryListResponse>(
        `/categories${queryString({
          kind: query.kind,
          includeArchived: query.includeArchived,
        })}`,
      ),
    create: (input: CreateCategoryInput) =>
      request<CategoryDto>('/categories', { method: 'POST', body: jsonBody(input) }),
    update: (id: string, input: UpdateCategoryInput) =>
      request<CategoryDto>(`/categories/${id}`, { method: 'PATCH', body: jsonBody(input) }),
  },
  tags: {
    list: (query: Partial<ListTagsQuery> = {}) =>
      request<TagDto[]>(`/tags${queryString({ q: query.q })}`),
    resolve: (input: EnsureTagsInput) =>
      request<TagDto[]>('/tags/resolve', { method: 'POST', body: jsonBody(input) }),
  },
  transactions: {
    list: (query: Partial<ListTransactionsQuery> = {}) =>
      request<TransactionListResponse>(
        `/transactions${queryString({
          cursor: query.cursor,
          limit: query.limit,
          from: query.from,
          to: query.to,
          accountId: query.accountId,
          categoryId: query.categoryId,
          type: query.type,
          status: query.status,
          q: query.q,
          sort: query.sort,
          direction: query.direction,
        })}`,
      ),
    get: (id: string) => request<TransactionDto>(`/transactions/${id}`),
    create: (input: CreateTransactionInput, idempotencyKey?: string) =>
      request<TransactionDto>('/transactions', {
        method: 'POST',
        body: jsonBody(input),
        headers: idempotencyKey ? { 'idempotency-key': idempotencyKey } : undefined,
      }),
    update: (id: string, input: UpdateTransactionInput) =>
      request<TransactionDto>(`/transactions/${id}`, { method: 'PATCH', body: jsonBody(input) }),
    remove: (id: string) => request<{ id: string }>(`/transactions/${id}`, { method: 'DELETE' }),
    removePurchase: (id: string) =>
      request<{ ids: string[] }>(`/transactions/${id}/purchase`, { method: 'DELETE' }),
    restore: (id: string) =>
      request<TransactionDto>(`/transactions/${id}/restore`, { method: 'POST' }),
    duplicate: (id: string, input: DuplicateTransactionInput = {}) =>
      request<TransactionDto>(`/transactions/${id}/duplicate`, {
        method: 'POST',
        body: jsonBody(input),
      }),
    spreadsheet: (query: SpreadsheetQuery) =>
      request<SpreadsheetResponse>(`/transactions/spreadsheet${transactionsQueryString(query)}`),
    bulkUpdate: (input: BulkUpdateTransactionsInput) =>
      request<BulkUpdateResultDto>('/transactions/bulk/update', {
        method: 'POST',
        body: jsonBody(input),
      }),
    bulkDelete: (ids: string[]) =>
      request<BulkDeleteResultDto>('/transactions/bulk/delete', {
        method: 'POST',
        body: jsonBody({ ids }),
      }),
    bulkRestore: (ids: string[]) =>
      request<BulkRestoreResultDto>('/transactions/bulk/restore', {
        method: 'POST',
        body: jsonBody({ ids }),
      }),
    bulkRestoreSnapshot: (input: BulkRestoreSnapshotInput) =>
      request<BulkRestoreSnapshotResultDto>('/transactions/bulk/restore-snapshot', {
        method: 'POST',
        body: jsonBody(input),
      }),
  },
};

function transactionsQueryString(query: Partial<SpreadsheetQuery>): string {
  return queryString({
    from: query.from,
    to: query.to,
    accountId: query.accountId,
    categoryId: query.categoryId,
    type: query.type,
    status: query.status,
    q: query.q,
    sort: query.sort,
    direction: query.direction,
    limit: query.limit,
  });
}

export interface ExportDownload {
  blob: Blob;
  filename: string;
}

/** Baixa o export em stream com os mesmos filtros da grade atual. */
export async function downloadTransactionsExport(
  query: ExportTransactionsQuery,
): Promise<ExportDownload> {
  const params = queryString({
    from: query.from,
    to: query.to,
    accountId: query.accountId,
    categoryId: query.categoryId,
    type: query.type,
    status: query.status,
    q: query.q,
    sort: query.sort,
    direction: query.direction,
    format: query.format,
  });
  const response = await fetch(`${API_BASE}/transactions/export${params}`, {
    method: 'GET',
    credentials: 'same-origin',
  });
  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const payload = contentType.includes('json') ? await response.json().catch(() => null) : null;
    const problem: ApiProblem =
      payload && typeof payload === 'object'
        ? (payload as ApiProblem)
        : {
            type: 'about:blank',
            title: 'Não foi possível exportar a planilha',
            status: response.status,
            code: 'EXPORT_FAILED',
          };
    throw new ApiError(problem, response.status);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? `finace-lancamentos.${query.format}`;
  return { blob, filename };
}

export interface SystemStatus {
  api: boolean;
  database: boolean;
  checkedAt: Date;
}

export async function fetchSystemStatus(): Promise<SystemStatus> {
  const [health, ready] = await Promise.allSettled([api.system.health(), api.system.ready()]);
  return {
    api: health.status === 'fulfilled',
    database: ready.status === 'fulfilled' && ready.value.database,
    checkedAt: new Date(),
  };
}
