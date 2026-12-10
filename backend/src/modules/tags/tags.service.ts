import { Injectable } from '@nestjs/common';
import type { TagDto } from '@finace/shared';
import { PrismaService } from '../../core/prisma/prisma.module';
import type { AuthContext } from '../../core/auth/auth.types';

/**
 * Tags são vocabulário livre do workspace. O `upsert` por nome mantém a
 * criação idempotente: digitar "viagem" duas vezes não cria duas tags.
 */
@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(auth: AuthContext, query: { q?: string }): Promise<TagDto[]> {
    const tags = await this.prisma.tag.findMany({
      where: {
        workspaceId: auth.workspaceId,
        ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
      },
      orderBy: { name: 'asc' },
      take: 200,
    });

    return tags.map((tag) => ({ id: tag.id, name: tag.name, color: tag.color }));
  }

  async ensure(auth: AuthContext, names: string[]): Promise<TagDto[]> {
    const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];

    const tags = await this.prisma.$transaction(
      unique.map((name) =>
        this.prisma.tag.upsert({
          where: { workspaceId_name: { workspaceId: auth.workspaceId, name } },
          create: { workspaceId: auth.workspaceId, name },
          update: {},
        }),
      ),
    );

    return tags.map((tag) => ({ id: tag.id, name: tag.name, color: tag.color }));
  }
}
