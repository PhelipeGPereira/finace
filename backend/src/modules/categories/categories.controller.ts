import { Controller, Get, Patch, Post } from '@nestjs/common';
import {
  createCategorySchema,
  idParamSchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
  type CategoryDto,
  type CategoryListQuery,
  type CategoryListResponse,
  type CreateCategoryInput,
  type UpdateCategoryInput,
} from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZBody, ZParam, ZQuery } from '../../core/http/zod.decorators';
import { CategoriesService } from './categories.service';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @ZQuery(listCategoriesQuerySchema) query: CategoryListQuery,
  ): Promise<CategoryListResponse> {
    return this.categories.list(auth, query);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @ZBody(createCategorySchema) body: CreateCategoryInput,
  ): Promise<CategoryDto> {
    return this.categories.create(auth, body);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
    @ZBody(updateCategorySchema) body: UpdateCategoryInput,
  ): Promise<CategoryDto> {
    return this.categories.update(auth, params.id, body);
  }
}
