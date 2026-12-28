import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  accountTotals,
  parseCivil,
  toISO,
  todayCivil,
  type AccountListQuery,
  type AccountListResponse,
  type AccountStatementQuery,
  type AccountDto,
  type CreateAccountInput,
  type StatementResponse,
  type TransactionTotalsDto,
  type UpdateAccountInput,
} from '@finace/shared';
import { PrismaService } from '../../core/prisma/prisma.module';
import type { AuthContext } from '../../core/auth/auth.types';
import { decodeCursor, encodeCursor } from '../../core/http/cursor';
import {
  toAccountDto,
  toTransactionDto,
  transactionInclude,
} from '../transactions/transaction.mapper';

interface DeltaMaps {
  income: Map<string, number>;
  expense: Map<string, number>;
  transferOut: Map<string, number>;
  transferIn: Map<string, number>;
}

/**
 * Saldos e extrato.
 *
 * O saldo de uma conta é `saldo inicial + Σ deltaFor(...)`. Em vez de carregar
 * todos os lançamentos no Node, agregamos no banco em quatro groupBy — um por
 * efeito (receita, despesa, transferência saindo, transferência entrando).
 */
@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(auth: AuthContext, query: AccountListQuery): Promise<AccountListResponse> {
    const accounts = await this.prisma.account.findMany({
      where: {
        workspaceId: auth.workspaceId,
        ...(query.includeArchived ? {} : { archivedAt: null }),
      },
    });

    const deltas = await this.loadDeltas(auth.workspaceId);
    const items = accounts
      .map((account) => toAccountDto(account, this.balanceOf(account, deltas)))
      .sort(compareAccounts);

    return { items, totals: accountTotals(items.map((item) => item.balanceCents)) };
  }

  async get(auth: AuthContext, id: string): Promise<AccountDto> {
    const account = await this.findAccount(auth.workspaceId, id);
    const deltas = await this.loadDeltas(auth.workspaceId);
    return toAccountDto(account, this.balanceOf(account, deltas));
  }

  async statement(
    auth: AuthContext,
    id: string,
    query: AccountStatementQuery,
  ): Promise<StatementResponse> {
    const account = await this.findAccount(auth.workspaceId, id);

    const from = query.from ? parseCivil(query.from) : undefined;
    const to = query.to ? parseCivil(query.to) : undefined;

    if (from && to && from.getTime() > to.getTime()) {
      throw new UnprocessableEntityException({
        code: 'INVALID_RANGE',
        title: 'Período inválido',
        detail: 'A data inicial não pode ser posterior à data final.',
      });
    }

    const dateFilter: Prisma.DateTimeFilter | undefined =
      from || to
        ? {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          }
        : undefined;

    const today = todayCivil(auth.workspaceTimezone);
    const cursor = decodeCursor(query.cursor);

    const participant: Prisma.TransactionWhereInput = {
      OR: [{ accountId: account.id }, { destinationAccountId: account.id }],
    };

    const cursorWhere: Prisma.TransactionWhereInput | undefined = cursor
      ? {
          OR: [
            { date: { lt: parseCivil(String(cursor.v)) } },
            { date: parseCivil(String(cursor.v)), id: { lt: cursor.id } },
          ],
        }
      : undefined;

    const [allDeltas, beforeDeltas, upToDeltas, totals, count, page] = await Promise.all([
      this.loadDeltas(auth.workspaceId),
      from
        ? this.loadDeltas(auth.workspaceId, { lt: from })
        : Promise.resolve<DeltaMaps | null>(null),
      to ? this.loadDeltas(auth.workspaceId, { lte: to }) : Promise.resolve<DeltaMaps | null>(null),
      this.loadPeriodTotals(auth.workspaceId, account.id, dateFilter),
      this.prisma.transaction.count({
        where: {
          workspaceId: auth.workspaceId,
          deletedAt: null,
          ...participant,
          ...(dateFilter ? { date: dateFilter } : {}),
        },
      }),
      this.prisma.transaction.findMany({
        where: {
          workspaceId: auth.workspaceId,
          deletedAt: null,
          ...(dateFilter ? { date: dateFilter } : {}),
          // Os dois filtros usam `OR`: espalhados no mesmo objeto, um apagaria o outro.
          AND: [participant, cursorWhere ?? {}],
        },
        include: transactionInclude,
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      }),
    ]);

    const hasMore = page.length > query.limit;
    const items = hasMore ? page.slice(0, query.limit) : page;
    const last = items.at(-1);

    const openingCents =
      Number(account.openingBalanceCents) +
      (beforeDeltas ? this.deltaForAccount(account.id, beforeDeltas) : 0);
    const closingCents =
      Number(account.openingBalanceCents) +
      this.deltaForAccount(account.id, upToDeltas ?? allDeltas);

    return {
      account: toAccountDto(account, this.balanceOf(account, allDeltas)),
      items: items.map((tx) => toTransactionDto(tx, today)),
      nextCursor: hasMore && last ? encodeCursor({ v: toISO(last.date), id: last.id }) : null,
      totals: { ...totals, count, openingCents, closingCents },
    };
  }

  async create(auth: AuthContext, input: CreateAccountInput): Promise<AccountDto> {
    const account = await this.prisma.account.create({
      data: {
        workspaceId: auth.workspaceId,
        name: input.name,
        type: input.type,
        institution: input.institution ?? null,
        openingBalanceCents: BigInt(input.openingBalanceCents),
        openingDate: input.openingDate
          ? parseCivil(input.openingDate)
          : todayCivil(auth.workspaceTimezone),
        color: input.color ?? null,
        icon: input.icon ?? null,
        sortOrder: await this.nextSortOrder(auth.workspaceId),
      },
    });

    return toAccountDto(account, Number(account.openingBalanceCents));
  }

  async update(auth: AuthContext, id: string, input: UpdateAccountInput): Promise<AccountDto> {
    const existing = await this.findAccount(auth.workspaceId, id);

    const data: Prisma.AccountUpdateInput = {};

    if (input.name !== undefined) data.name = input.name;
    if (input.type !== undefined) data.type = input.type;
    if (input.institution !== undefined) data.institution = input.institution || null;
    if (input.openingBalanceCents !== undefined) {
      data.openingBalanceCents = BigInt(input.openingBalanceCents);
    }
    if (input.openingDate !== undefined) data.openingDate = parseCivil(input.openingDate);
    if (input.color !== undefined) data.color = input.color || null;
    if (input.icon !== undefined) data.icon = input.icon || null;
    if (input.archived !== undefined) data.archivedAt = input.archived ? new Date() : null;

    const account = await this.prisma.account.update({ where: { id: existing.id }, data });
    const deltas = await this.loadDeltas(auth.workspaceId);

    return toAccountDto(account, this.balanceOf(account, deltas));
  }

  private async findAccount(workspaceId: string, id: string) {
    const account = await this.prisma.account.findFirst({ where: { id, workspaceId } });
    if (!account) throw accountNotFound();
    return account;
  }

  private async nextSortOrder(workspaceId: string): Promise<number> {
    const last = await this.prisma.account.findFirst({
      where: { workspaceId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return (last?.sortOrder ?? 0) + 1;
  }

  private async loadDeltas(workspaceId: string, date?: Prisma.DateTimeFilter): Promise<DeltaMaps> {
    const where: Prisma.TransactionWhereInput = {
      workspaceId,
      deletedAt: null,
      ...(date ? { date } : {}),
    };

    const [income, expense, transferOut, transferIn] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['accountId'],
        where: { ...where, type: 'INCOME' },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['accountId'],
        where: { ...where, type: 'EXPENSE' },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['accountId'],
        where: { ...where, type: 'TRANSFER' },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['destinationAccountId'],
        where: { ...where, type: 'TRANSFER' },
        _sum: { amountCents: true },
      }),
    ]);

    const maps: DeltaMaps = {
      income: new Map(),
      expense: new Map(),
      transferOut: new Map(),
      transferIn: new Map(),
    };

    for (const row of income) {
      maps.income.set(row.accountId, Number(row._sum.amountCents ?? 0));
    }
    for (const row of expense) {
      maps.expense.set(row.accountId, Number(row._sum.amountCents ?? 0));
    }
    for (const row of transferOut) {
      maps.transferOut.set(row.accountId, Number(row._sum.amountCents ?? 0));
    }
    for (const row of transferIn) {
      if (row.destinationAccountId) {
        maps.transferIn.set(row.destinationAccountId, Number(row._sum.amountCents ?? 0));
      }
    }

    return maps;
  }

  private deltaForAccount(accountId: string, deltas: DeltaMaps): number {
    return (
      (deltas.income.get(accountId) ?? 0) -
      (deltas.expense.get(accountId) ?? 0) -
      (deltas.transferOut.get(accountId) ?? 0) +
      (deltas.transferIn.get(accountId) ?? 0)
    );
  }

  private balanceOf(
    account: { id: string; openingBalanceCents: bigint },
    deltas: DeltaMaps,
  ): number {
    return Number(account.openingBalanceCents) + this.deltaForAccount(account.id, deltas);
  }

  private async loadPeriodTotals(
    workspaceId: string,
    accountId: string,
    date?: Prisma.DateTimeFilter,
  ): Promise<Omit<TransactionTotalsDto, 'count'>> {
    const rows = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: {
        workspaceId,
        deletedAt: null,
        accountId,
        type: { in: ['INCOME', 'EXPENSE'] },
        ...(date ? { date } : {}),
      },
      _sum: { amountCents: true },
    });

    let incomeCents = 0;
    let expenseCents = 0;

    for (const row of rows) {
      const total = Number(row._sum.amountCents ?? 0);
      if (row.type === 'INCOME') incomeCents = total;
      if (row.type === 'EXPENSE') expenseCents = total;
    }

    return { incomeCents, expenseCents, netCents: incomeCents - expenseCents };
  }
}

function compareAccounts(a: AccountDto, b: AccountDto): number {
  if (a.archived !== b.archived) return a.archived ? 1 : -1;
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  return a.name.localeCompare(b.name, 'pt-BR');
}

function accountNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'ACCOUNT_NOT_FOUND',
    title: 'Conta não encontrada',
    detail: 'A conta pode ter sido removida ou pertence a outro espaço.',
  });
}
