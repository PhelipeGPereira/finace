import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import type { LoginInput, RegisterInput, Role } from '@finace/shared';
import { PrismaService } from '../prisma/prisma.module';
import { seedDefaultCategories } from '../default-categories';
import { generateCsrfToken, generateSessionToken, hashToken } from './cookies';
import { sessionTtlMs } from '../env';
import type { IssuedSession, SessionMeta } from './auth.types';

export interface AuthBundle {
  user: { id: string; name: string; email: string };
  workspace: { id: string; name: string; currency: string; timezone: string };
  role: Role;
  session: IssuedSession;
}

/** Hash descartável para igualar o tempo de resposta quando o e-mail não existe. */
let dummyHashPromise: Promise<string> | null = null;

function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hash('finace-timing-equalizer');
  return dummyHashPromise;
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async register(input: RegisterInput, meta: SessionMeta): Promise<AuthBundle> {
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_TAKEN',
        title: 'E-mail já cadastrado',
        detail: 'Tente entrar ou use outro e-mail.',
      });
    }

    const passwordHash = await hash(input.password);

    const { user, workspace } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: input.name, email: input.email, passwordHash },
      });

      const workspace = await tx.workspace.create({
        data: { name: `Finanças de ${firstName(input.name)}` },
      });

      await tx.membership.create({
        data: { userId: user.id, workspaceId: workspace.id, role: 'OWNER' },
      });

      await seedDefaultCategories(tx, workspace.id);

      return { user, workspace };
    });

    const session = await this.createSession(user.id, meta);

    return {
      user: { id: user.id, name: user.name, email: user.email },
      workspace: publicWorkspace(workspace),
      role: 'OWNER',
      session,
    };
  }

  async login(input: LoginInput, meta: SessionMeta): Promise<AuthBundle> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });

    if (!user) {
      // Verifica contra um hash descartável para não vazar, pelo tempo de
      // resposta, se o e-mail existe.
      await verify(await getDummyHash(), input.password).catch(() => false);
      throw invalidCredentials();
    }

    const valid = await verify(user.passwordHash, input.password).catch(() => false);
    if (!valid) throw invalidCredentials();

    const membership = await this.prisma.membership.findFirst({
      where: { userId: user.id },
      include: { workspace: true },
      orderBy: { createdAt: 'asc' },
    });

    if (!membership) {
      throw new ForbiddenException({
        code: 'NO_WORKSPACE',
        title: 'Usuário sem espaço financeiro',
        detail: 'Crie um novo cadastro para começar.',
      });
    }

    const session = await this.createSession(user.id, meta);

    return {
      user: { id: user.id, name: user.name, email: user.email },
      workspace: publicWorkspace(membership.workspace),
      role: membership.role,
      session,
    };
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }

  private async createSession(userId: string, meta: SessionMeta): Promise<IssuedSession> {
    const token = generateSessionToken();
    const csrfToken = generateCsrfToken();
    const expiresAt = new Date(Date.now() + sessionTtlMs);

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt,
        ip: meta.ip?.slice(0, 64),
        userAgent: meta.userAgent?.slice(0, 255),
      },
    });

    return { token, csrfToken, expiresAt };
  }
}

function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'INVALID_CREDENTIALS',
    title: 'E-mail ou senha incorretos',
    detail: 'Confira os dados e tente novamente.',
  });
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? 'você';
}

function publicWorkspace(workspace: {
  id: string;
  name: string;
  currency: string;
  timezone: string;
}) {
  return {
    id: workspace.id,
    name: workspace.name,
    currency: workspace.currency,
    timezone: workspace.timezone,
  };
}
