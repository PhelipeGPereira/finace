import { Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import {
  accountStatementQuerySchema,
  createAccountSchema,
  idParamSchema,
  listAccountsQuerySchema,
  updateAccountSchema,
  type AccountListQuery,
  type AccountListResponse,
  type AccountStatementQuery,
  type AccountDto,
  type CreateAccountInput,
  type StatementResponse,
  type UpdateAccountInput,
} from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZBody, ZParam, ZQuery } from '../../core/http/zod.decorators';
import { AccountsService } from './accounts.service';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @ZQuery(listAccountsQuerySchema) query: AccountListQuery,
  ): Promise<AccountListResponse> {
    return this.accounts.list(auth, query);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @ZBody(createAccountSchema) body: CreateAccountInput,
  ): Promise<AccountDto> {
    return this.accounts.create(auth, body);
  }

  @Get(':id/statement')
  statement(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
    @ZQuery(accountStatementQuerySchema) query: AccountStatementQuery,
  ): Promise<StatementResponse> {
    return this.accounts.statement(auth, params.id, query);
  }

  @Get(':id')
  get(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
  ): Promise<AccountDto> {
    return this.accounts.get(auth, params.id);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
    @ZBody(updateAccountSchema) body: UpdateAccountInput,
  ): Promise<AccountDto> {
    return this.accounts.update(auth, params.id, body);
  }

  /** Arquivar é um PATCH com `archived`; não existe DELETE de conta. */
  @HttpCode(200)
  @Post(':id/archive')
  archive(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
  ): Promise<AccountDto> {
    return this.accounts.update(auth, params.id, { archived: true });
  }
}
