import { Injectable } from '@nestjs/common';
import { todayCivil, type CardDto, type CreateCardInput } from '@finace/shared';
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
