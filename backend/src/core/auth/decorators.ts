import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { AuthContext } from './auth.types';

export const IS_PUBLIC_KEY = 'finace:isPublic';

/** Marca a rota como acessível sem sessão (login, registro, health). */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/** Injeta o contexto autenticado resolvido pelo AuthGuard. */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext => {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    if (!request.auth) {
      throw new Error('CurrentAuth usado em rota sem AuthGuard.');
    }
    return request.auth;
  },
);
