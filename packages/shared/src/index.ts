export * from './enums';
export * from './money';
export * from './dates';
export * from './transactions';
export * from './schemas';
export * from './contracts';

/** Contrato de sessão devolvido por `GET /auth/me`. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface AuthWorkspace {
  id: string;
  name: string;
  currency: string;
  timezone: string;
}

export interface AuthResponse {
  user: AuthUser;
  workspace: AuthWorkspace;
  role: string;
}

/** Formato de erro da API (RFC 7807). */
export interface ApiProblem {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  requestId?: string;
  errors?: Array<{ path: string; message: string }>;
}
export * from './card-invoices';
export * from './recurrence';
export * from './period';
export * from './dashboard';
