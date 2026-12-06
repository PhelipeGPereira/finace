import { Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from '@finace/shared';
import { AuthService } from './auth.service';
import { CurrentAuth, Public } from './decorators';
import type { AuthContext, IssuedSession } from './auth.types';
import { CSRF_COOKIE, SESSION_COOKIE, csrfCookieOptions, sessionCookieOptions } from './cookies';
import { ZBody } from '../http/zod.decorators';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @HttpCode(201)
  async register(
    @ZBody(registerSchema) body: RegisterInput,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const bundle = await this.auth.register(body, metaFrom(request));
    writeSessionCookies(reply, bundle.session);
    return { user: bundle.user, workspace: bundle.workspace, role: bundle.role };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @ZBody(loginSchema) body: LoginInput,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const bundle = await this.auth.login(body, metaFrom(request));
    writeSessionCookies(reply, bundle.session);
    return { user: bundle.user, workspace: bundle.workspace, role: bundle.role };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    const cookies = (request as FastifyRequest & { cookies?: Record<string, string> }).cookies;
    await this.auth.logout(cookies?.[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    reply.clearCookie(CSRF_COOKIE, { path: '/' });
  }

  @Get('me')
  me(@CurrentAuth() auth: AuthContext) {
    return {
      user: { id: auth.userId, name: auth.name, email: auth.email },
      workspace: {
        id: auth.workspaceId,
        name: auth.workspaceName,
        currency: auth.workspaceCurrency,
        timezone: auth.workspaceTimezone,
      },
      role: auth.role,
    };
  }
}

function metaFrom(request: FastifyRequest) {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent'],
  };
}

function writeSessionCookies(reply: FastifyReply, session: IssuedSession): void {
  reply.setCookie(SESSION_COOKIE, session.token, sessionCookieOptions());
  reply.setCookie(CSRF_COOKIE, session.csrfToken, csrfCookieOptions());
}

/** Mantido para o caso de o guard não ter rodado; nunca deve acontecer. */
export function assertAuth(auth: AuthContext | undefined): AuthContext {
  if (!auth) throw new UnauthorizedException({ code: 'UNAUTHENTICATED' });
  return auth;
}
