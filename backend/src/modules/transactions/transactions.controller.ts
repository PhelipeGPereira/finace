import { Controller, Delete, Get, Headers, HttpCode, Patch, Post, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  bulkDeleteTransactionsSchema,
  bulkRestoreSnapshotSchema,
  bulkRestoreTransactionsSchema,
  bulkUpdateTransactionsSchema,
  createTransactionSchema,
  duplicateTransactionSchema,
  exportTransactionsQuerySchema,
  idParamSchema,
  listTransactionsQuerySchema,
  spreadsheetQuerySchema,
  updateTransactionSchema,
  type BulkDeleteResultDto,
  type BulkDeleteTransactionsInput,
  type BulkRestoreResultDto,
  type BulkRestoreSnapshotInput,
  type BulkRestoreSnapshotResultDto,
  type BulkRestoreTransactionsInput,
  type BulkUpdateResultDto,
  type BulkUpdateTransactionsInput,
  type CreateTransactionInput,
  type DuplicateTransactionInput,
  type ExportTransactionsQuery,
  type ListTransactionsQuery,
  type SpreadsheetQuery,
  type SpreadsheetResponse,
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

  /**
   * Grade da planilha. Rotas estáticas ficam antes de `:id`.
   */
  @Get('spreadsheet')
  spreadsheet(
    @CurrentAuth() auth: AuthContext,
    @ZQuery(spreadsheetQuerySchema) query: SpreadsheetQuery,
  ): Promise<SpreadsheetResponse> {
    return this.transactions.spreadsheet(auth, query);
  }

  /** Export CSV/XLSX em streaming com os mesmos filtros e totais da grade. */
  @Get('export')
  export(
    @CurrentAuth() auth: AuthContext,
    @ZQuery(exportTransactionsQuerySchema) query: ExportTransactionsQuery,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    return this.transactions.export(auth, query, reply);
  }

  @HttpCode(200)
  @Post('bulk/update')
  bulkUpdate(
    @CurrentAuth() auth: AuthContext,
    @ZBody(bulkUpdateTransactionsSchema) body: BulkUpdateTransactionsInput,
  ): Promise<BulkUpdateResultDto> {
    return this.transactions.bulkUpdate(auth, body);
  }

  @HttpCode(200)
  @Post('bulk/delete')
  bulkDelete(
    @CurrentAuth() auth: AuthContext,
    @ZBody(bulkDeleteTransactionsSchema) body: BulkDeleteTransactionsInput,
  ): Promise<BulkDeleteResultDto> {
    return this.transactions.bulkDelete(auth, body.ids);
  }

  @HttpCode(200)
  @Post('bulk/restore')
  bulkRestore(
    @CurrentAuth() auth: AuthContext,
    @ZBody(bulkRestoreTransactionsSchema) body: BulkRestoreTransactionsInput,
  ): Promise<BulkRestoreResultDto> {
    return this.transactions.bulkRestore(auth, body.ids);
  }

  @HttpCode(200)
  @Post('bulk/restore-snapshot')
  bulkRestoreSnapshot(
    @CurrentAuth() auth: AuthContext,
    @ZBody(bulkRestoreSnapshotSchema) body: BulkRestoreSnapshotInput,
  ): Promise<BulkRestoreSnapshotResultDto> {
    return this.transactions.bulkRestoreSnapshot(auth, body);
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
