import { Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import {
  createCardSchema,
  idParamSchema,
  type CardDto,
  type CreateCardInput,
  type InvoiceSummaryDto,
  updateCardSchema,
  type UpdateCardInput,
} from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZBody, ZParam } from '../../core/http/zod.decorators';
import { CardsService } from './cards.service';

@Controller('cards')
export class CardsController {
  constructor(private readonly cards: CardsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<CardDto[]> {
    return this.cards.list(auth);
  }

  @Get(':id/invoices')
  invoices(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
  ): Promise<InvoiceSummaryDto[]> {
    return this.cards.invoices(auth, params.id);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
    @ZBody(updateCardSchema) body: UpdateCardInput,
  ): Promise<CardDto> {
    return this.cards.update(auth, params.id, body);
  }

  @HttpCode(200)
  @Post(':id/archive')
  archive(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
  ): Promise<{ id: string }> {
    return this.cards.archive(auth, params.id);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @ZBody(createCardSchema) body: CreateCardInput,
  ): Promise<CardDto> {
    return this.cards.create(auth, body);
  }
}
