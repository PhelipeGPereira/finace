import { Controller, Get } from '@nestjs/common';
import { addDays, addMonths, startOfMonth, todayCivil, type DashboardDto } from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { PrismaService } from '../../core/prisma/prisma.module';
import { AccountsService } from '../accounts/accounts.service';

@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
  ) {}

  @Get()
  async month(@CurrentAuth() auth: AuthContext): Promise<DashboardDto> {
    const start = startOfMonth(todayCivil(auth.workspaceTimezone));
    const end = addDays(addMonths(start, 1), -1);
    const live = { workspaceId: auth.workspaceId, deletedAt: null };

    const [{ items }, byType, pending] = await Promise.all([
      this.accounts.list(auth, { includeArchived: false }),
      // Competência: conta pela data da compra. Transferência fica de fora.
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: { ...live, date: { gte: start, lte: end }, type: { in: ['INCOME', 'EXPENSE'] } },
        _sum: { amountCents: true },
      }),
      // Contas a pagar até o fim do mês, incluindo atrasadas. Cartão é cobrado pela fatura.
      this.prisma.transaction.aggregate({
        where: {
          ...live,
          type: 'EXPENSE',
          paidAt: null,
          account: { type: { not: 'CREDIT_CARD' } },
          OR: [{ dueDate: { lte: end } }, { dueDate: null, date: { lte: end } }],
        },
        _sum: { amountCents: true },
      }),
    ]);

    const total = (type: 'INCOME' | 'EXPENSE') =>
      Number(byType.find((row) => row.type === type)?._sum.amountCents ?? 0);
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

    return {
      balanceCents: sum(items.filter((a) => a.type !== 'CREDIT_CARD').map((a) => a.balanceCents)),
      cardDebtCents: -sum(items.filter((a) => a.type === 'CREDIT_CARD').map((a) => a.balanceCents)),
      incomeCents: total('INCOME'),
      expenseCents: total('EXPENSE'),
      pendingCents: Number(pending._sum.amountCents ?? 0),
    };
  }
}
