import type { Role } from '@finace/shared';

/** Contexto resolvido pelo AuthGuard em toda requisição autenticada. */
export interface AuthContext {
  userId: string;
  sessionId: string;
  name: string;
  email: string;
  workspaceId: string;
  workspaceName: string;
  workspaceCurrency: string;
  workspaceTimezone: string;
  role: Role;
}

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export interface IssuedSession {
  token: string;
  csrfToken: string;
  expiresAt: Date;
}
