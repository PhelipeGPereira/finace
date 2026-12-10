import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { Category } from '@prisma/client';
import { Prisma } from '@prisma/client';
import type {
  CategoryKind,
  CategoryDto,
  CategoryListQuery,
  CategoryListResponse,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@finace/shared';
import { PrismaService } from '../../core/prisma/prisma.module';
import type { AuthContext } from '../../core/auth/auth.types';

/**
 * Categorias em árvore de dois níveis.
 *
 * O limite de dois níveis é uma decisão de produto: mantém relatórios e
 * orçamentos legíveis. O servidor recusa criar um terceiro nível em vez de
 * deixar a UI quebrar depois.
 */
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(auth: AuthContext, query: CategoryListQuery): Promise<CategoryListResponse> {
    const categories = await this.prisma.category.findMany({
      where: {
        workspaceId: auth.workspaceId,
        ...(query.kind ? { kind: query.kind } : {}),
        ...(query.includeArchived ? {} : { archivedAt: null }),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    const byId = new Map(categories.map((category) => [category.id, toCategoryDto(category)]));
    const roots: CategoryDto[] = [];

    for (const category of byId.values()) {
      category.children = [];
    }

    for (const category of byId.values()) {
      const parent = category.parentId ? byId.get(category.parentId) : undefined;
      if (parent) parent.children!.push(category);
      else if (!category.parentId) roots.push(category);
    }

    // Orfãs (pai arquivado/filtrado) não podem desaparecer silenciosamente.
    for (const category of byId.values()) {
      if (category.parentId && !byId.has(category.parentId)) roots.push(category);
    }

    return { items: roots };
  }
  async create(auth: AuthContext, input: CreateCategoryInput): Promise<CategoryDto> {
    let parent: Category | null = null;

    if (input.parentId) {
      parent = await this.findCategory(auth.workspaceId, input.parentId);

      if (parent.parentId) {
        throw new UnprocessableEntityException({
          code: 'CATEGORY_DEPTH',
          title: 'Hierarquia de categorias',
          detail: 'Categorias têm no máximo dois níveis: grupo e subcategoria.',
        });
      }

      if (parent.kind !== input.kind) {
        throw new UnprocessableEntityException({
          code: 'CATEGORY_KIND_MISMATCH',
          title: 'Tipo de categoria incompatível',
          detail: 'A subcategoria precisa ter o mesmo tipo do grupo.',
        });
      }
    }

    const category = await this.prisma.category.create({
      data: {
        workspaceId: auth.workspaceId,
        parentId: input.parentId ?? null,
        name: input.name,
        kind: input.kind,
        color: input.color ?? parent?.color ?? null,
        icon: input.icon ?? null,
        sortOrder: input.sortOrder ?? (await this.nextSortOrder(auth.workspaceId, input.kind)),
      },
    });

    return toCategoryDto(category);
  }

  async update(auth: AuthContext, id: string, input: UpdateCategoryInput): Promise<CategoryDto> {
    const existing = await this.findCategory(auth.workspaceId, id);

    const data: Prisma.CategoryUpdateInput = {};

    if (input.name !== undefined) data.name = input.name;
    if (input.color !== undefined) data.color = input.color || null;
    if (input.icon !== undefined) data.icon = input.icon || null;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

    const nextKind = input.kind ?? existing.kind;

    if (input.kind !== undefined && input.kind !== existing.kind) {
      const usage = await this.prisma.transaction.count({
        where: {
          workspaceId: auth.workspaceId,
          deletedAt: null,
          OR: [{ categoryId: id }, { category: { parentId: id } }],
        },
      });

      if (usage > 0) {
        throw new UnprocessableEntityException({
          code: 'CATEGORY_IN_USE',
          title: 'Categoria em uso',
          detail: 'Não é possível mudar o tipo de uma categoria já usada em lançamentos.',
        });
      }

      await this.prisma.category.updateMany({
        where: { workspaceId: auth.workspaceId, parentId: id },
        data: { kind: input.kind },
      });

      data.kind = input.kind;
    }

    if (input.parentId !== undefined) {
      if (input.parentId === id) {
        throw new UnprocessableEntityException({
          code: 'CATEGORY_SELF_PARENT',
          title: 'Categoria inválida',
          detail: 'Uma categoria não pode ser filha dela mesma.',
        });
      }

      const childCount = await this.prisma.category.count({
        where: { workspaceId: auth.workspaceId, parentId: id, archivedAt: null },
      });

      if (input.parentId && childCount > 0) {
        throw new UnprocessableEntityException({
          code: 'CATEGORY_HAS_CHILDREN',
          title: 'Categoria com subcategorias',
          detail: 'Mova ou remova as subcategorias antes de transformá-la em subcategoria.',
        });
      }

      if (input.parentId) {
        const parent = await this.findCategory(auth.workspaceId, input.parentId);

        if (parent.parentId) {
          throw new UnprocessableEntityException({
            code: 'CATEGORY_DEPTH',
            title: 'Hierarquia de categorias',
            detail: 'Categorias têm no máximo dois níveis: grupo e subcategoria.',
          });
        }

        if (parent.kind !== nextKind) {
          throw new UnprocessableEntityException({
            code: 'CATEGORY_KIND_MISMATCH',
            title: 'Tipo de categoria incompatível',
            detail: 'A subcategoria precisa ter o mesmo tipo do grupo.',
          });
        }
      }

      data.parent = input.parentId ? { connect: { id: input.parentId } } : { disconnect: true };
      if (!input.color && input.parentId) {
        data.color = (await this.findCategory(auth.workspaceId, input.parentId)).color;
      }
    }

    if (input.archived !== undefined) {
      data.archivedAt = input.archived ? new Date() : null;

      // Arquivar um grupo arquiva o conjunto; restaurar devolve o conjunto.
      await this.prisma.category.updateMany({
        where: { workspaceId: auth.workspaceId, parentId: id },
        data: { archivedAt: input.archived ? new Date() : null },
      });
    }

    const category = await this.prisma.category.update({ where: { id: existing.id }, data });
    return toCategoryDto(category);
  }

  private async findCategory(workspaceId: string, id: string): Promise<Category> {
    const category = await this.prisma.category.findFirst({ where: { id, workspaceId } });
    if (!category) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        title: 'Categoria não encontrada',
        detail: 'A categoria pode ter sido removida ou pertence a outro espaço.',
      });
    }
    return category;
  }

  private async nextSortOrder(workspaceId: string, kind: CategoryKind): Promise<number> {
    const last = await this.prisma.category.findFirst({
      where: { workspaceId, kind },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return (last?.sortOrder ?? 0) + 1;
  }
}

function toCategoryDto(category: Category): CategoryDto {
  return {
    id: category.id,
    parentId: category.parentId,
    name: category.name,
    kind: category.kind,
    color: category.color,
    icon: category.icon,
    sortOrder: category.sortOrder,
    archived: category.archivedAt !== null,
  };
}
