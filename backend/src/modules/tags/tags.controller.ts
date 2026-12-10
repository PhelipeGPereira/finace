import { Controller, Get, Post } from '@nestjs/common';
import {
  ensureTagsSchema,
  listTagsQuerySchema,
  type EnsureTagsInput,
  type ListTagsQuery,
  type TagDto,
} from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZBody, ZQuery } from '../../core/http/zod.decorators';
import { TagsService } from './tags.service';

@Controller('tags')
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @ZQuery(listTagsQuerySchema) query: ListTagsQuery,
  ): Promise<TagDto[]> {
    return this.tags.list(auth, query);
  }

  @Post('resolve')
  resolve(
    @CurrentAuth() auth: AuthContext,
    @ZBody(ensureTagsSchema) body: EnsureTagsInput,
  ): Promise<TagDto[]> {
    return this.tags.ensure(auth, body.names);
  }
}
