import type { ApiProblem, AuthResponse, LoginInput, RegisterInput } from '@finace/shared';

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
};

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
