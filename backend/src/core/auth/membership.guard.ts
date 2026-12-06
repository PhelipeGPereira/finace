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
import type { AuthContext } from './auth.types';
import { IS_PUBLIC_KEY } from './decorators';

/**
 * Guard global que roda depois do `AuthGuard`.
 *
 * Responsabilidade: garantir que a sessão pertence de fato a um workspace e
 * permitir trocar de workspace via header `x-workspace-id` — sem confiar no
 * que o cliente mandou (a associação é sempre conferida no banco).
 *
 * O `AuthGuard` já resolve o primeiro workspace do usuário; este guard
 * revalida a associação para que uma sessão antiga não continue operando num
 * workspace do qual o usuário foi removido.
 */
@Injectable()
export class MembershipGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const auth = request.auth;

    // Sem sessão, o `AuthGuard` é quem deve ter barrado a requisição.
    if (!auth) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        title: 'Sessão expirada ou inexistente',
        detail: 'Entre novamente para continuar.',
      });
    }

    const header = request.headers['x-workspace-id'];
    const requestedWorkspaceId = Array.isArray(header) ? header[0] : header;
    const workspaceId = requestedWorkspaceId ?? auth.workspaceId;

    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_workspaceId: { userId: auth.userId, workspaceId },
      },
      include: { workspace: true },
    });

    if (!membership) {
      throw new ForbiddenException({
        code: 'WORKSPACE_FORBIDDEN',
        title: 'Workspace não disponível',
        detail: 'Sua conta não tem acesso a este workspace.',
      });
    }

    request.auth = {
      ...auth,
      workspaceId: membership.workspaceId,
      workspaceName: membership.workspace.name,
      workspaceCurrency: membership.workspace.currency,
      workspaceTimezone: membership.workspace.timezone,
      role: membership.role as Role,
    } satisfies AuthContext;

    return true;
  }
}
