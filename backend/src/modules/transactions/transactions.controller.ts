import { Controller, Delete, Get, Headers, HttpCode, Patch, Post } from '@nestjs/common';
import {
  createTransactionSchema,
  duplicateTransactionSchema,
  idParamSchema,
  listTransactionsQuerySchema,
  updateTransactionSchema,
  type CreateTransactionInput,
  type DuplicateTransactionInput,
  type ListTransactionsQuery,
  type TransactionDto,
  type TransactionListResponse,
  type UpdateTransactionInput,
} from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZBody, ZParam, ZQuery } from '../../core/http/zod.decorators';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @ZQuery(listTransactionsQuerySchema) query: ListTransactionsQuery,
  ): Promise<TransactionListResponse> {
    return this.transactions.list(auth, query);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @ZBody(createTransactionSchema) body: CreateTransactionInput,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<TransactionDto> {
    return this.transactions.create(auth, body, idempotencyKey);
  }

  @Get(':id')
  get(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
  ): Promise<TransactionDto> {
    return this.transactions.get(auth, params.id);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
    @ZBody(updateTransactionSchema) body: UpdateTransactionInput,
  ): Promise<TransactionDto> {
    return this.transactions.update(auth, params.id, body);
  }

  @HttpCode(200)
  @Delete(':id')
  remove(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
  ): Promise<{ id: string }> {
    return this.transactions.remove(auth, params.id);
  }

  @HttpCode(200)
  @Delete(':id/purchase')
  removePurchase(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
  ): Promise<{ ids: string[] }> {
    return this.transactions.removePurchase(auth, params.id);
  }

  @Post(':id/restore')
  restore(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
  ): Promise<TransactionDto> {
    return this.transactions.restore(auth, params.id);
  }

  @Post(':id/duplicate')
  duplicate(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
    @ZBody(duplicateTransactionSchema) body: DuplicateTransactionInput,
  ): Promise<TransactionDto> {
    return this.transactions.duplicate(auth, params.id, body);
  }
}
