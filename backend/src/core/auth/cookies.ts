import { createHash, randomBytes } from 'node:crypto';
import { sessionTtlMs } from '../env';

export const SESSION_COOKIE = 'finace_session';
export const CSRF_COOKIE = 'finace_csrf';

/** Token opaco de 256 bits. Nunca guardamos o token: só o hash. */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function generateCsrfToken(): string {
  return randomBytes(24).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(sessionTtlMs / 1000),
  };
}

/**
 * O cookie de CSRF é **legível por JS** de propósito (double-submit):
 * o cliente copia o valor para o header e o servidor compara. Um site
 * terceiro não consegue ler o cookie nem forjar o header.
 */
export function csrfCookieOptions() {
  return {
    ...sessionCookieOptions(),
    httpOnly: false,
  };
}
