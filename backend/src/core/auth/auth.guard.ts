import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import type { Role } from '@finace/shared';
import { PrismaService } from '../prisma/prisma.module';
import { env } from '../env';
import { CSRF_COOKIE, SESSION_COOKIE, hashToken } from './cookies';
import type { AuthContext } from './auth.types';
import { IS_PUBLIC_KEY } from './decorators';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Guard global. Ordem:
 *  1. Confere `Origin` (bloqueia requisição vinda de outro site).
 *  2. Resolve sessão a partir do cookie opaco.
 *  3. Rotas públicas param aqui.
 *  4. Exige sessão válida.
 *  5. Exige CSRF em métodos de escrita (double-submit).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    this.assertOrigin(request);

    const token = readCookie(request, SESSION_COOKIE);
    if (token) {
      request.auth = await this.resolveAuth(request, token);
    }

    if (isPublic) return true;

    if (!request.auth) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        title: 'Sessão expirada ou inexistente',
        detail: 'Entre novamente para continuar.',
      });
    }

    if (!SAFE_METHODS.has(request.method)) {
      this.assertCsrf(request);
    }

    return true;
  }

  private assertOrigin(request: FastifyRequest): void {
    const origin = request.headers.origin;
    if (!origin) return;
    if (origin !== env.APP_ORIGIN) {
      throw new ForbiddenException({
        code: 'ORIGIN_NOT_ALLOWED',
        title: 'Origem não permitida',
        detail: 'A requisição veio de um domínio não autorizado.',
      });
    }
  }

  private assertCsrf(request: FastifyRequest): void {
    const cookie = readCookie(request, CSRF_COOKIE);
    const header = request.headers['x-csrf-token'];
    const provided = Array.isArray(header) ? header[0] : header;

    if (!cookie || !provided || cookie !== provided) {
      throw new ForbiddenException({
        code: 'CSRF_FAILED',
        title: 'Falha na verificação de segurança',
        detail: 'Recarregue a página e tente novamente.',
      });
    }
  }

  private async resolveAuth(
    request: FastifyRequest,
    token: string,
  ): Promise<AuthContext | undefined> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: {
        user: {
          include: {
            memberships: {
              include: { workspace: true },
              orderBy: { createdAt: 'asc' },
              take: 1,
            },
          },
        },
      },
    });

    if (!session || session.expiresAt.getTime() <= Date.now()) return undefined;

    const membership = session.user.memberships[0];
    if (!membership) return undefined;

    // Marca presença sem segurar a requisição (uma escrita por minuto no máximo).
    if (Date.now() - session.lastSeenAt.getTime() > 60_000) {
      void this.prisma.session
        .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined);
    }

    return {
      userId: session.user.id,
      sessionId: session.id,
      name: session.user.name,
      email: session.user.email,
      workspaceId: membership.workspaceId,
      workspaceName: membership.workspace.name,
      workspaceCurrency: membership.workspace.currency,
      workspaceTimezone: membership.workspace.timezone,
      role: membership.role as Role,
    };
  }
}

function readCookie(request: FastifyRequest, name: string): string | undefined {
  const cookies = (request as FastifyRequest & { cookies?: Record<string, string> }).cookies;
  return cookies?.[name];
}
