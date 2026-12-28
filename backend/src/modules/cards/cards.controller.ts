import { Controller, Get, Post } from '@nestjs/common';
import {
  createCardSchema,
  idParamSchema,
  type CardDto,
  type CreateCardInput,
  type InvoiceSummaryDto,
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

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @ZBody(createCardSchema) body: CreateCardInput,
  ): Promise<CardDto> {
    return this.cards.create(auth, body);
  }
}
