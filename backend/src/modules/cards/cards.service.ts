import { Injectable, NotFoundException } from '@nestjs/common';
import {
  groupInvoices,
  todayCivil,
  type CardDto,
  type CreateCardInput,
  type InvoiceSummaryDto,
} from '@finace/shared';
import { PrismaService } from '../../core/prisma/prisma.module';
import type { AuthContext } from '../../core/auth/auth.types';
import { AccountsService } from '../accounts/accounts.service';

@Injectable()
export class CardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
  ) {}

  async list(auth: AuthContext): Promise<CardDto[]> {
    // O saldo vem do mesmo cálculo das contas: dívida no cartão é saldo negativo.
    const { items } = await this.accounts.list(auth, { includeArchived: false });
    const byId = new Map(items.map((account) => [account.id, account]));
    const cards = await this.prisma.creditCard.findMany({
      where: { account: { workspaceId: auth.workspaceId, archivedAt: null } },
      orderBy: { createdAt: 'asc' },
    });

    return cards.map((card) => {
      const account = byId.get(card.accountId);
      const limitCents = Number(card.limitCents);
      return {
        id: card.id,
        accountId: card.accountId,
        name: account?.name ?? '',
        limitCents,
        availableCents: limitCents + (account?.balanceCents ?? 0),
        closingDay: card.closingDay,
        dueDay: card.dueDay,
      };
    });
  }

  async invoices(auth: AuthContext, id: string): Promise<InvoiceSummaryDto[]> {
    const card = await this.prisma.creditCard.findFirst({
      where: { id, account: { workspaceId: auth.workspaceId } },
    });
    if (!card) {
      throw new NotFoundException({ code: 'CARD_NOT_FOUND', title: 'Cartão não encontrado' });
    }

    // Transferência para o cartão é pagamento de fatura, não entra no total.
    const rows = await this.prisma.transaction.findMany({
      where: {
        workspaceId: auth.workspaceId,
        accountId: card.accountId,
        deletedAt: null,
        type: { in: ['EXPENSE', 'INCOME'] },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    });

    const payments = await this.prisma.transaction.aggregate({
      where: {
        workspaceId: auth.workspaceId,
        destinationAccountId: card.accountId,
        deletedAt: null,
        type: 'TRANSFER',
      },
      _sum: { amountCents: true },
    });

    return groupInvoices(
      card,
      rows.map((row) => ({
        description: row.description,
        date: row.date,
        amountCents: (row.type === 'INCOME' ? -1 : 1) * Number(row.amountCents),
      })),
      todayCivil(auth.workspaceTimezone),
      Number(payments._sum.amountCents ?? 0),
    );
  }

  async create(auth: AuthContext, input: CreateCardInput): Promise<CardDto> {
    const { name, limitCents, ...card } = input;
    // Escrita aninhada: conta e cartão nascem na mesma transação.
    const account = await this.prisma.account.create({
      data: {
        workspaceId: auth.workspaceId,
        name,
        type: 'CREDIT_CARD',
        openingDate: todayCivil(auth.workspaceTimezone),
        creditCard: { create: { ...card, limitCents: BigInt(limitCents) } },
      },
      include: { creditCard: true },
    });

    return {
      id: account.creditCard!.id,
      accountId: account.id,
      name,
      limitCents,
      availableCents: limitCents,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
    };
  }
}
