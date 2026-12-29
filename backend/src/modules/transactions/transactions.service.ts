import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { Writable } from 'node:stream';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { Prisma } from '@prisma/client';
import {
  parseCivil,
  toISO,
  todayCivil,
  validateTransferShape,
  type BulkDeleteResultDto,
  type BulkRestoreResultDto,
  type BulkRestoreSnapshotInput,
  type BulkRestoreSnapshotResultDto,
  type BulkUpdateResultDto,
  type BulkUpdateTransactionsInput,
  type CreateTransactionInput,
  type DuplicateTransactionInput,
  type ExportTransactionsQuery,
  type ListTransactionsQuery,
  type SpreadsheetQuery,
  type SpreadsheetResponse,
  type SpreadsheetSort,
  type TransactionDto,
  type TransactionListResponse,
  type TransactionTotalsDto,
  type TxType,
  type UpdateTransactionInput,
  installmentDates,
  splitInstallments,
} from '@finace/shared';
import { PrismaService } from '../../core/prisma/prisma.module';
import type { AuthContext } from '../../core/auth/auth.types';
import { decodeCursor, encodeCursor } from '../../core/http/cursor';
import { TagsService } from '../tags/tags.service';
import { toTransactionDto, transactionInclude } from './transaction.mapper';
import {
  csvHeaderLine,
  csvTransactionLine,
  exportFilename,
  totalsCsvLines,
  writeXlsxStream,
} from './transactions-export';

type TransactionFilterQuery = Pick<
  SpreadsheetQuery,
  'from' | 'to' | 'accountId' | 'categoryId' | 'type' | 'status' | 'q'
>;

const EXPORT_BATCH_SIZE = 1_000;

interface TagInput {
  tagIds?: string[];
  tagNames?: string[];
}

/**
 * Lançamentos: receitas, despesas e transferências.
 *
 * Três invariantes guiam tudo aqui:
 *  - `amountCents` é sempre positivo; o sinal é derivado do tipo na leitura.
 *  - Transferência é **uma** linha com conta de destino, nunca duas despesas.
 *  - Excluir é soft delete; o saldo só muda porque a linha sai das agregações.
 */
@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tags: TagsService,
  ) {}

  async list(auth: AuthContext, query: ListTransactionsQuery): Promise<TransactionListResponse> {
    const today = todayCivil(auth.workspaceTimezone);
    const base = await this.buildWhere(auth, query, today);

    const [rows, count, totalsRows] = await Promise.all([
      this.prisma.transaction.findMany({
        where: { AND: [...base, this.keysetCondition(query)] },
        include: transactionInclude,
        orderBy: this.orderBy(query),
        take: query.limit + 1,
      }),
      this.prisma.transaction.count({ where: { AND: base } }),
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: { AND: [...base, { type: { in: ['INCOME', 'EXPENSE'] } }] },
        _sum: { amountCents: true },
      }),
    ]);

    const hasMore = rows.length > query.limit;
    const items = hasMore ? rows.slice(0, query.limit) : rows;
    const last = items.at(-1);

    return {
      items: items.map((tx) => toTransactionDto(tx, today)),
      nextCursor: hasMore && last ? encodeCursor(this.cursorOf(query.sort, last)) : null,
      totals: this.totalsFrom(totalsRows, count),
    };
  }

  /**
   * Grade da planilha (F5).
   *
   * Os totais vêm do mesmo `where` das linhas e do export — inclusive quando
   * o teto de linhas da grade é atingido. Assim rodapé, painel e arquivo
   * exportado nunca divergem.
   */
  async spreadsheet(auth: AuthContext, query: SpreadsheetQuery): Promise<SpreadsheetResponse> {
    const today = todayCivil(auth.workspaceTimezone);
    const base = await this.buildWhere(auth, query, today);

    const [rows, count, totalsRows] = await Promise.all([
      this.prisma.transaction.findMany({
        where: { AND: base },
        include: transactionInclude,
        orderBy: this.orderBy(query),
        take: query.limit,
      }),
      this.prisma.transaction.count({ where: { AND: base } }),
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: { AND: [...base, { type: { in: ['INCOME', 'EXPENSE'] } }] },
        _sum: { amountCents: true },
      }),
    ]);

    return {
      items: rows.map((tx) => toTransactionDto(tx, today)),
      totals: this.totalsFrom(totalsRows, count),
      totalRows: count,
      limited: count > rows.length,
      limit: query.limit,
    };
  }

  /**
   * Export CSV/XLSX em stream, em lotes, com memória constante.
   * A consulta (`base` + ordenação) e os totais são os mesmos da grade.
   */
  async export(
    auth: AuthContext,
    query: ExportTransactionsQuery,
    reply: FastifyReply,
  ): Promise<void> {
    const today = todayCivil(auth.workspaceTimezone);
    const base = await this.buildWhere(auth, query, today);

    const [count, groupedTotals] = await Promise.all([
      this.prisma.transaction.count({ where: { AND: base } }),
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: { AND: [...base, { type: { in: ['INCOME', 'EXPENSE'] } }] },
        _sum: { amountCents: true },
      }),
    ]);
    const totals = this.totalsFrom(groupedTotals, count);

    const filename = exportFilename(query.format, toISO(today));
    const disposition = `attachment; filename="${filename}"`;

    const stream = reply.raw;
    reply.hijack();

    try {
      if (query.format === 'csv') {
        stream.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': disposition,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        // BOM para o Excel pt-BR reconhecer UTF-8.
        await writeChunk(stream, '\uFEFF');
        let buffer = `${csvHeaderLine()}\r\n`;
        for await (const tx of this.iterateExportRows(base, query, today)) {
          buffer += `${csvTransactionLine(tx)}\r\n`;
          if (buffer.length >= 64 * 1024) {
            await writeChunk(stream, buffer);
            buffer = '';
          }
        }
        buffer += `${totalsCsvLines(totals).join('\r\n')}\r\n`;
        if (buffer) await writeChunk(stream, buffer);
        stream.end();
        return;
      }

      stream.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': disposition,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });

      // `WorkbookWriter` faz streaming das linhas direto no stream HTTP.
      await writeXlsxStream(this.iterateExportRows(base, query, today), totals, stream);
      if (!stream.writableEnded) stream.end();
    } catch (error) {
      // A resposta já foi entregue ao socket: garante que o cliente não fique pendurado.
      if (!stream.headersSent) {
        stream.writeHead(500, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        stream.end(JSON.stringify({ code: 'EXPORT_FAILED', title: 'Falha ao exportar' }));
      } else if (!stream.writableEnded) {
        stream.destroy(error instanceof Error ? error : undefined);
      }
    }
  }

  private async *iterateExportRows(
    base: Prisma.TransactionWhereInput[],
    query: Pick<ExportTransactionsQuery, 'sort' | 'direction'>,
    today: Date,
  ): AsyncGenerator<TransactionDto> {
    let cursorId: string | undefined;
    for (;;) {
      const rows = await this.prisma.transaction.findMany({
        where: { AND: base },
        include: transactionInclude,
        orderBy: this.orderBy(query),
        take: EXPORT_BATCH_SIZE,
        ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
      });
      if (!rows.length) break;
      for (const row of rows) yield toTransactionDto(row, today);
      if (rows.length < EXPORT_BATCH_SIZE) break;
      cursorId = rows[rows.length - 1].id;
    }
  }

  /** Edição em lote = uma única instrução SQL e um único item de undo. */
  async bulkUpdate(
    auth: AuthContext,
    input: BulkUpdateTransactionsInput,
  ): Promise<BulkUpdateResultDto> {
    const ids = [...new Set(input.ids)];
    const rows = await this.prisma.transaction.findMany({
      where: { workspaceId: auth.workspaceId, deletedAt: null, id: { in: ids } },
      select: { id: true, type: true },
    });
    if (!rows.length) throw transactionNotFound();

    const data: Prisma.TransactionUncheckedUpdateManyInput = {};

    if (input.accountId !== undefined) {
      await this.assertAccounts(auth, input.accountId, undefined, false);
      if (rows.some((row) => row.type === 'TRANSFER')) {
        throw new UnprocessableEntityException({
          code: 'TRANSFER_BULK_UNSUPPORTED',
          title: 'Transferência não entra nessa alteração em lote',
          detail: 'Altere a conta de transferências individualmente para manter o destino válido.',
        });
      }
      data.accountId = input.accountId;
    }

    if (input.categoryId === null) {
      data.categoryId = null;
    } else if (input.categoryId !== undefined) {
      if (rows.some((row) => row.type === 'TRANSFER')) {
        throw new UnprocessableEntityException({
          code: 'TRANSFER_BULK_UNSUPPORTED',
          title: 'Transferência não recebe categoria',
          detail: 'Remova as transferências da seleção para alterar a categoria em lote.',
        });
      }
      const kinds = new Set(rows.map((row) => row.type));
      for (const type of kinds) {
        await this.assertCategoryKind(auth, type, input.categoryId);
      }
      data.categoryId = input.categoryId;
    }

    if (input.paymentMethod !== undefined) data.paymentMethod = input.paymentMethod;
    if (input.markPaid !== undefined) data.paidAt = input.markPaid ? new Date() : null;

    const foundIds = rows.map((row) => row.id);
    const result = await this.prisma.transaction.updateMany({
      where: { workspaceId: auth.workspaceId, deletedAt: null, id: { in: foundIds } },
      data,
    });

    return { updated: result.count, ids: foundIds };
  }

  async bulkDelete(auth: AuthContext, idsInput: string[]): Promise<BulkDeleteResultDto> {
    const ids = [...new Set(idsInput)];
    const rows = await this.prisma.transaction.findMany({
      where: { workspaceId: auth.workspaceId, deletedAt: null, id: { in: ids } },
      select: { id: true },
    });
    const foundIds = rows.map((row) => row.id);
    if (foundIds.length) {
      await this.prisma.transaction.updateMany({
        where: { workspaceId: auth.workspaceId, deletedAt: null, id: { in: foundIds } },
        data: { deletedAt: new Date() },
      });
    }
    return { ids: foundIds };
  }

  async bulkRestore(auth: AuthContext, idsInput: string[]): Promise<BulkRestoreResultDto> {
    const ids = [...new Set(idsInput)];
    const rows = await this.prisma.transaction.findMany({
      where: { workspaceId: auth.workspaceId, deletedAt: { not: null }, id: { in: ids } },
      select: { id: true },
    });
    const foundIds = rows.map((row) => row.id);
    if (foundIds.length) {
      await this.prisma.transaction.updateMany({
        where: { workspaceId: auth.workspaceId, id: { in: foundIds } },
        data: { deletedAt: null },
      });
    }
    return { restored: foundIds.length, ids: foundIds };
  }

  /**
   * Restaura um snapshot de campos (Desfazer de lote) em uma única transação.
   * Não revalida forma/categoria: o snapshot veio do próprio banco.
   */
  async bulkRestoreSnapshot(
    auth: AuthContext,
    input: BulkRestoreSnapshotInput,
  ): Promise<BulkRestoreSnapshotResultDto> {
    const seen = new Set<string>();
    const items = input.items.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });

    const found = await this.prisma.transaction.findMany({
      where: { workspaceId: auth.workspaceId, deletedAt: null, id: { in: items.map((i) => i.id) } },
      select: { id: true },
    });
    const allowed = new Set(found.map((row) => row.id));
    const valid = items.filter((item) => allowed.has(item.id));
    if (!valid.length) throw transactionNotFound();

    await this.prisma.$transaction(
      valid.map((item) =>
        this.prisma.transaction.update({
          where: { id: item.id },
          data: {
            categoryId: item.categoryId,
            accountId: item.accountId,
            destinationAccountId: item.destinationAccountId,
            paymentMethod: item.paymentMethod,
            paidAt: item.paidAt ? new Date(item.paidAt) : null,
          },
        }),
      ),
    );
    return { updated: valid.length };
  }

  async get(auth: AuthContext, id: string): Promise<TransactionDto> {
    const tx = await this.prisma.transaction.findFirst({
      where: { id, workspaceId: auth.workspaceId, deletedAt: null },
      include: transactionInclude,
    });
    if (!tx) throw transactionNotFound();
    return toTransactionDto(tx, todayCivil(auth.workspaceTimezone));
  }

  async create(
    auth: AuthContext,
    input: CreateTransactionInput,
    idempotencyKey?: string,
  ): Promise<TransactionDto> {
    if (idempotencyKey) {
      const existing = await this.findByIdempotencyKey(auth.workspaceId, idempotencyKey);
      if (existing) return this.toDto(auth, existing.id);
    }

    await this.assertTransferShape(input);
    await this.assertAccounts(auth, input.accountId, input.destinationAccountId, true);
    await this.assertCategoryKind(auth, input.type, input.categoryId);
    const tagIds = await this.resolveTags(auth, input);
    const parts = await this.planInstallments(auth, input);

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const groupId = parts.length > 1 ? randomUUID() : null;
        const rows = [];

        for (const [index, part] of parts.entries()) {
          const row = await tx.transaction.create({
            data: {
              workspaceId: auth.workspaceId,
              type: input.type,
              description: groupId
                ? `${input.description} (${index + 1}/${parts.length})`
                : input.description,
              amountCents: BigInt(part.amountCents),
              date: part.date,
              dueDate: !groupId && input.dueDate ? parseCivil(input.dueDate) : null,
              paidAt: !groupId && input.paidAt ? new Date(input.paidAt) : null,
              accountId: input.accountId,
              destinationAccountId: input.destinationAccountId ?? null,
              categoryId: input.categoryId ?? null,
              paymentMethod: input.paymentMethod,
              notes: input.notes ?? null,
              createdById: auth.userId,
              // A chave é única: fica só na primeira parcela.
              idempotencyKey: index === 0 ? (idempotencyKey ?? null) : null,
              installmentGroupId: groupId,
              installmentNumber: groupId ? index + 1 : null,
              installmentTotal: groupId ? parts.length : null,
            },
          });
          rows.push(row);

          if (tagIds?.length) {
            await tx.transactionTag.createMany({
              data: tagIds.map((tagId) => ({ transactionId: row.id, tagId })),
            });
          }
        }

        return tx.transaction.findUniqueOrThrow({
          where: { id: rows[0].id },
          include: transactionInclude,
        });
      });

      return toTransactionDto(created, todayCivil(auth.workspaceTimezone));
    } catch (error) {
      // Corrida de idempotência: outra requisição ganhou o unique. Devolve a dela.
      if (idempotencyKey && isUniqueViolation(error)) {
        const existing = await this.findByIdempotencyKey(auth.workspaceId, idempotencyKey);
        if (existing) return this.toDto(auth, existing.id);
      }
      throw error;
    }
  }

  /** Uma entrada por linha a gravar: a própria compra, ou uma por parcela. */
  private async planInstallments(auth: AuthContext, input: CreateTransactionInput) {
    const count = input.installments ?? 1;
    const date = parseCivil(input.date);
    if (count === 1) return [{ date, amountCents: input.amountCents }];

    const card = await this.prisma.creditCard.findFirst({
      where: { accountId: input.accountId, account: { workspaceId: auth.workspaceId } },
    });
    if (!card || input.type !== 'EXPENSE' || input.amountCents < count) {
      throw new UnprocessableEntityException({
        code: 'INVALID_INSTALLMENTS',
        title: 'Parcelamento inválido',
        detail:
          'Só despesas no cartão de crédito podem ser parceladas, com 1 centavo ou mais por parcela.',
      });
    }

    const amounts = splitInstallments(input.amountCents, count);
    return installmentDates(card, date, count).map((day, index) => ({
      date: day,
      amountCents: amounts[index],
    }));
  }

  async update(
    auth: AuthContext,
    id: string,
    input: UpdateTransactionInput,
  ): Promise<TransactionDto> {
    const existing = await this.findLive(auth.workspaceId, id);

    if (input.expectedUpdatedAt && input.expectedUpdatedAt !== existing.updatedAt.toISOString()) {
      throw new ConflictException({
        code: 'STALE_WRITE',
        title: 'Lançamento alterado em outro lugar',
        detail:
          'Recarregue o lançamento antes de salvar para não sobrescrever a alteração mais recente.',
      });
    }

    if (input.installments && input.installments > 1) {
      throw new UnprocessableEntityException({
        code: 'INSTALLMENTS_NOT_SUPPORTED',
        title: 'Parcelamento ainda não disponível',
        detail: 'Parcelamento entra junto com cartões e faturas.',
      });
    }

    const next = {
      type: input.type ?? existing.type,
      accountId: input.accountId ?? existing.accountId,
      destinationAccountId:
        input.destinationAccountId !== undefined
          ? input.destinationAccountId
          : existing.destinationAccountId,
      categoryId: input.categoryId !== undefined ? input.categoryId : existing.categoryId,
    };

    await this.assertTransferShape(next);
    await this.assertAccounts(auth, next.accountId, next.destinationAccountId, false);
    await this.assertCategoryKind(auth, next.type, next.categoryId);

    const tagIds =
      input.tagIds !== undefined || input.tagNames !== undefined
        ? await this.resolveTags(auth, input)
        : undefined;

    const data: Prisma.TransactionUncheckedUpdateInput = {};

    if (input.type !== undefined) data.type = input.type;
    if (input.description !== undefined) data.description = input.description;
    if (input.amountCents !== undefined) data.amountCents = BigInt(input.amountCents);
    if (input.date !== undefined) data.date = parseCivil(input.date);
    if (input.dueDate !== undefined)
      data.dueDate = input.dueDate ? parseCivil(input.dueDate) : null;
    if (input.paidAt !== undefined) data.paidAt = input.paidAt ? new Date(input.paidAt) : null;
    if (input.accountId !== undefined) data.accountId = input.accountId;
    if (input.destinationAccountId !== undefined) {
      data.destinationAccountId = input.destinationAccountId ?? null;
    }
    if (input.categoryId !== undefined) data.categoryId = input.categoryId ?? null;
    if (input.paymentMethod !== undefined) data.paymentMethod = input.paymentMethod;
    if (input.notes !== undefined) data.notes = input.notes ?? null;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.transaction.update({ where: { id: existing.id }, data });

      if (tagIds !== undefined) {
        await tx.transactionTag.deleteMany({ where: { transactionId: existing.id } });
        if (tagIds.length) {
          await tx.transactionTag.createMany({
            data: tagIds.map((tagId) => ({ transactionId: existing.id, tagId })),
          });
        }
      }

      return tx.transaction.findUniqueOrThrow({
        where: { id: existing.id },
        include: transactionInclude,
      });
    });

    return toTransactionDto(updated, todayCivil(auth.workspaceTimezone));
  }

  async remove(auth: AuthContext, id: string): Promise<{ id: string }> {
    const existing = await this.findLive(auth.workspaceId, id);
    await this.prisma.transaction.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return { id: existing.id };
  }

  /** Exclui todas as parcelas da compra. Devolve os ids para o "Desfazer". */
  async removePurchase(auth: AuthContext, id: string): Promise<{ ids: string[] }> {
    const existing = await this.findLive(auth.workspaceId, id);
    const rows = await this.prisma.transaction.findMany({
      where: {
        workspaceId: auth.workspaceId,
        deletedAt: null,
        ...(existing.installmentGroupId
          ? { installmentGroupId: existing.installmentGroupId }
          : { id: existing.id }),
      },
      select: { id: true },
    });
    const ids = rows.map((row) => row.id);
    await this.prisma.transaction.updateMany({
      where: { id: { in: ids } },
      data: { deletedAt: new Date() },
    });
    return { ids };
  }

  async restore(auth: AuthContext, id: string): Promise<TransactionDto> {
    const existing = await this.prisma.transaction.findFirst({
      where: { id, workspaceId: auth.workspaceId },
      include: transactionInclude,
    });
    if (!existing) throw transactionNotFound();

    const restored = await this.prisma.transaction.update({
      where: { id: existing.id },
      data: { deletedAt: null },
      include: transactionInclude,
    });

    return toTransactionDto(restored, todayCivil(auth.workspaceTimezone));
  }

  async duplicate(
    auth: AuthContext,
    id: string,
    input: DuplicateTransactionInput,
  ): Promise<TransactionDto> {
    const existing = await this.findLive(auth.workspaceId, id);
    const today = todayCivil(auth.workspaceTimezone);
    const date = input.date ? parseCivil(input.date) : today;

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.transaction.create({
        data: {
          workspaceId: auth.workspaceId,
          type: existing.type,
          description: existing.description,
          amountCents: existing.amountCents,
          date,
          dueDate: null,
          paidAt: null,
          accountId: existing.accountId,
          destinationAccountId: existing.destinationAccountId,
          categoryId: existing.categoryId,
          paymentMethod: existing.paymentMethod,
          notes: existing.notes,
          createdById: auth.userId,
        },
      });

      const tags = await tx.transactionTag.findMany({
        where: { transactionId: existing.id },
        select: { tagId: true },
      });
      if (tags.length) {
        await tx.transactionTag.createMany({
          data: tags.map((tag) => ({ transactionId: row.id, tagId: tag.tagId })),
        });
      }

      return tx.transaction.findUniqueOrThrow({
        where: { id: row.id },
        include: transactionInclude,
      });
    });

    return toTransactionDto(created, today);
  }

  // -------------------------------------------------------------------------
  // Internos
  // -------------------------------------------------------------------------

  private async buildWhere(
    auth: AuthContext,
    query: TransactionFilterQuery,
    today: Date,
  ): Promise<Prisma.TransactionWhereInput[]> {
    const and: Prisma.TransactionWhereInput[] = [
      { workspaceId: auth.workspaceId, deletedAt: null },
    ];

    if (query.from || query.to) {
      and.push({
        date: {
          ...(query.from ? { gte: parseCivil(query.from) } : {}),
          ...(query.to ? { lte: parseCivil(query.to) } : {}),
        },
      });
    }

    if (
      query.from &&
      query.to &&
      parseCivil(query.from).getTime() > parseCivil(query.to).getTime()
    ) {
      throw new UnprocessableEntityException({
        code: 'INVALID_RANGE',
        title: 'Período inválido',
        detail: 'A data inicial não pode ser posterior à data final.',
      });
    }

    const accountIds = toArray(query.accountId);
    if (accountIds.length) {
      and.push({
        OR: [{ accountId: { in: accountIds } }, { destinationAccountId: { in: accountIds } }],
      });
    }

    const categoryIds = toArray(query.categoryId);
    if (categoryIds.length) {
      // Filtrar por um grupo inclui as subcategorias: é o que o usuário espera.
      const children = await this.prisma.category.findMany({
        where: { workspaceId: auth.workspaceId, parentId: { in: categoryIds } },
        select: { id: true },
      });
      and.push({ categoryId: { in: [...categoryIds, ...children.map((child) => child.id)] } });
    }

    if (query.type) and.push({ type: query.type });

    if (query.status) {
      const status: Prisma.TransactionWhereInput =
        query.status === 'PAID'
          ? { paidAt: { not: null } }
          : query.status === 'PENDING'
            ? {
                paidAt: null,
                OR: [{ dueDate: { gte: today } }, { dueDate: null, date: { gte: today } }],
              }
            : {
                paidAt: null,
                OR: [{ dueDate: { lt: today } }, { dueDate: null, date: { lt: today } }],
              };
      and.push(status);
    }

    if (query.q) {
      and.push({
        OR: [
          { description: { contains: query.q, mode: 'insensitive' } },
          { notes: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }

    return and;
  }

  private orderBy(query: {
    sort: SpreadsheetSort | ListTransactionsQuery['sort'];
    direction: 'asc' | 'desc';
  }): Prisma.TransactionOrderByWithRelationInput[] {
    const direction = query.direction;
    switch (query.sort) {
      case 'amount':
        return [{ amountCents: direction }, { id: direction }];
      case 'description':
        return [{ description: direction }, { id: direction }];
      case 'createdAt':
        return [{ createdAt: direction }, { id: direction }];
      case 'account':
        return [{ account: { name: direction } }, { id: direction }];
      case 'category':
        return [{ category: { name: direction } }, { id: direction }];
      case 'type':
        return [{ type: direction }, { id: direction }];
      case 'date':
      default:
        return [{ date: direction }, { id: direction }];
    }
  }

  private keysetCondition(query: ListTransactionsQuery): Prisma.TransactionWhereInput {
    const cursor = decodeCursor(query.cursor);
    if (!cursor) return {};

    const idCmp = query.direction === 'asc' ? { gt: cursor.id } : { lt: cursor.id };

    switch (query.sort) {
      case 'amount': {
        const value = BigInt(Math.trunc(Number(cursor.v)));
        return query.direction === 'asc'
          ? { OR: [{ amountCents: { gt: value } }, { amountCents: value, id: idCmp }] }
          : { OR: [{ amountCents: { lt: value } }, { amountCents: value, id: idCmp }] };
      }
      case 'description': {
        const value = String(cursor.v);
        return query.direction === 'asc'
          ? { OR: [{ description: { gt: value } }, { description: value, id: idCmp }] }
          : { OR: [{ description: { lt: value } }, { description: value, id: idCmp }] };
      }
      case 'createdAt': {
        const value = new Date(String(cursor.v));
        return query.direction === 'asc'
          ? { OR: [{ createdAt: { gt: value } }, { createdAt: value, id: idCmp }] }
          : { OR: [{ createdAt: { lt: value } }, { createdAt: value, id: idCmp }] };
      }
      case 'date':
      default: {
        const value = parseCivil(String(cursor.v));
        return query.direction === 'asc'
          ? { OR: [{ date: { gt: value } }, { date: value, id: idCmp }] }
          : { OR: [{ date: { lt: value } }, { date: value, id: idCmp }] };
      }
    }
  }

  private cursorOf(
    sort: ListTransactionsQuery['sort'],
    row: {
      id: string;
      date: Date;
      amountCents: bigint;
      description: string;
      createdAt: Date;
    },
  ) {
    switch (sort) {
      case 'amount':
        return { v: Number(row.amountCents), id: row.id };
      case 'description':
        return { v: row.description, id: row.id };
      case 'createdAt':
        return { v: row.createdAt.toISOString(), id: row.id };
      case 'date':
      default:
        return { v: toISO(row.date), id: row.id };
    }
  }

  private totalsFrom(
    rows: Array<{ type: string; _sum: { amountCents: bigint | null } }>,
    count: number,
  ): TransactionTotalsDto {
    let incomeCents = 0;
    let expenseCents = 0;

    for (const row of rows) {
      const total = Number(row._sum.amountCents ?? 0);
      if (row.type === 'INCOME') incomeCents = total;
      if (row.type === 'EXPENSE') expenseCents = total;
    }

    return { count, incomeCents, expenseCents, netCents: incomeCents - expenseCents };
  }

  private async assertTransferShape(input: {
    type: TxType;
    accountId: string;
    destinationAccountId?: string | null;
    categoryId?: string | null;
  }): Promise<void> {
    const errors = validateTransferShape(input);
    if (errors.length) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION_ERROR',
        title: 'Dados inválidos',
        errors: errors.map((message) => ({ path: '(raiz)', message })),
      });
    }
  }

  private async assertAccounts(
    auth: AuthContext,
    accountId: string,
    destinationAccountId: string | null | undefined,
    blockArchived: boolean,
  ): Promise<void> {
    const ids = [...new Set([accountId, destinationAccountId].filter((id): id is string => !!id))];
    const accounts = await this.prisma.account.findMany({
      where: { id: { in: ids }, workspaceId: auth.workspaceId },
      select: { id: true, archivedAt: true },
    });

    if (accounts.length !== ids.length) {
      throw new UnprocessableEntityException({
        code: 'ACCOUNT_NOT_FOUND',
        title: 'Conta não encontrada',
        detail: 'A conta selecionada não existe ou pertence a outro espaço.',
      });
    }

    if (blockArchived && accounts.some((account) => account.archivedAt)) {
      throw new UnprocessableEntityException({
        code: 'ACCOUNT_ARCHIVED',
        title: 'Conta arquivada',
        detail: 'Reative a conta antes de lançar nela.',
      });
    }
  }

  private async assertCategoryKind(
    auth: AuthContext,
    type: TxType,
    categoryId: string | null | undefined,
  ): Promise<void> {
    if (!categoryId) return;

    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, workspaceId: auth.workspaceId },
      select: { kind: true, archivedAt: true },
    });

    if (!category) {
      throw new UnprocessableEntityException({
        code: 'CATEGORY_NOT_FOUND',
        title: 'Categoria não encontrada',
        detail: 'A categoria selecionada não existe ou pertence a outro espaço.',
      });
    }

    if (category.archivedAt) {
      throw new UnprocessableEntityException({
        code: 'CATEGORY_ARCHIVED',
        title: 'Categoria arquivada',
        detail: 'Escolha uma categoria ativa.',
      });
    }

    if (type !== 'INCOME' && type !== 'EXPENSE') return;
    if (category.kind !== type) {
      throw new UnprocessableEntityException({
        code: 'CATEGORY_KIND_MISMATCH',
        title: 'Tipo de categoria incompatível',
        detail:
          type === 'INCOME'
            ? 'Receitas usam categorias de receita.'
            : 'Despesas usam categorias de despesa.',
      });
    }
  }

  private async resolveTags(auth: AuthContext, input: TagInput): Promise<string[] | undefined> {
    if (input.tagIds === undefined && input.tagNames === undefined) return undefined;

    const ids = new Set(input.tagIds ?? []);
    if (input.tagNames?.length) {
      for (const tag of await this.tags.ensure(auth, input.tagNames)) ids.add(tag.id);
    }

    const list = [...ids];
    if (list.length) {
      const found = await this.prisma.tag.count({
        where: { workspaceId: auth.workspaceId, id: { in: list } },
      });
      if (found !== list.length) {
        throw new UnprocessableEntityException({
          code: 'TAG_NOT_FOUND',
          title: 'Tag não encontrada',
          detail: 'Uma das tags selecionadas não existe ou pertence a outro espaço.',
        });
      }
    }

    return list;
  }

  private async findLive(workspaceId: string, id: string) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id, workspaceId, deletedAt: null },
    });
    if (!tx) throw transactionNotFound();
    return tx;
  }

  private findByIdempotencyKey(workspaceId: string, key: string) {
    return this.prisma.transaction.findFirst({
      where: { workspaceId, idempotencyKey: key },
      select: { id: true, deletedAt: true },
    });
  }

  private async toDto(auth: AuthContext, id: string): Promise<TransactionDto> {
    const tx = await this.prisma.transaction.findUniqueOrThrow({
      where: { id },
      include: transactionInclude,
    });
    return toTransactionDto(tx, todayCivil(auth.workspaceTimezone));
  }
}

async function writeChunk(stream: Writable, chunk: string): Promise<void> {
  if (stream.write(chunk)) return;
  await once(stream, 'drain');
}

function toArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function transactionNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'TRANSACTION_NOT_FOUND',
    title: 'Lançamento não encontrado',
    detail: 'O lançamento pode ter sido excluído ou pertence a outro espaço.',
  });
}
