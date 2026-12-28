import { Controller, Get, Post } from '@nestjs/common';
import { createCardSchema, type CardDto, type CreateCardInput } from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZBody } from '../../core/http/zod.decorators';
import { CardsService } from './cards.service';

@Controller('cards')
export class CardsController {
  constructor(private readonly cards: CardsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<CardDto[]> {
    return this.cards.list(auth);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @ZBody(createCardSchema) body: CreateCardInput,
  ): Promise<CardDto> {
    return this.cards.create(auth, body);
  }
}
