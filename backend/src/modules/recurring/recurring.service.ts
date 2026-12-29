import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  addDays,
  occurrencesBetween,
  parseCivil,
  todayCivil,
  toISO,
  type CreateRecurringRuleInput,
  type UpdateRecurringRuleInput,
} from '@finace/shared';
import { PrismaService } from '../../core/prisma/prisma.module';
import type { AuthContext } from '../../core/auth/auth.types';

const HOUR = 60 * 60 * 1000;

@Injectable()
export class RecurringService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RecurringService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    const run = () =>
      void this.materialize().catch((error) => this.logger.error('Falha nas recorrências', error));
    run();
    this.timer = setInterval(run, HOUR);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /**
   * Cria os lançamentos devidos até hoje. Rodar duas vezes não duplica: o banco
   * tem UNIQUE(recurringRuleId, occurrenceKey). Uma ocorrência excluída também
   * não volta, porque a linha (soft delete) continua ocupando a chave.
   */
  async materialize(workspaceId?: string): Promise<void> {
    const rules = await this.prisma.recurringRule.findMany({
      where: {
        active: true,
        account: { archivedAt: null },
        ...(workspaceId ? { workspaceId } : {}),
      },
      include: { workspace: true },
    });

    for (const rule of rules) {
      const today = todayCivil(rule.workspace.timezone);
      const dates = occurrencesBetween(rule, rule.nextRunAt, today);
      if (!dates.length) continue;

      await this.prisma.$transaction([
        this.prisma.transaction.createMany({
          data: dates.map((date) => ({
            workspaceId: rule.workspaceId,
            type: rule.type,
            description: rule.description,
            amountCents: rule.amountCents,
            accountId: rule.accountId,
            categoryId: rule.categoryId,
            paymentMethod: rule.paymentMethod,
            date,
            paidAt: rule.autoPost ? new Date() : null,
            recurringRuleId: rule.id,
            occurrenceKey: toISO(date),
          })),
          skipDuplicates: true,
        }),
        this.prisma.recurringRule.update({
          where: { id: rule.id },
          data: { nextRunAt: addDays(today, 1) },
        }),
      ]);
    }
  }

  async list(auth: AuthContext) {
    const rules = await this.prisma.recurringRule.findMany({
      where: { workspaceId: auth.workspaceId },
      orderBy: { createdAt: 'asc' },
    });
    return rules.map((rule) => ({
      id: rule.id,
      description: rule.description,
      type: rule.type,
      amountCents: Number(rule.amountCents),
      frequency: rule.frequency,
      active: rule.active,
      nextDate: rule.active ? nextDate(rule, todayCivil(auth.workspaceTimezone)) : null,
    }));
  }

  async create(auth: AuthContext, input: CreateRecurringRuleInput): Promise<{ ok: true }> {
    const { workspaceId } = auth;
    const account = await this.prisma.account.findFirst({
      where: { id: input.accountId, workspaceId, archivedAt: null },
    });
    const category = input.categoryId
      ? await this.prisma.category.findFirst({
          where: { id: input.categoryId, workspaceId, kind: input.type as 'INCOME' | 'EXPENSE' },
        })
      : null;
    if (!account || (input.categoryId && !category)) {
      throw new UnprocessableEntityException({
        code: 'INVALID_RULE',
        title: 'Conta ou categoria inválida',
      });
    }

    const startDate = parseCivil(input.startDate);
    await this.prisma.recurringRule.create({
      data: {
        ...input,
        workspaceId,
        amountCents: BigInt(input.amountCents),
        startDate,
        endDate: input.endDate ? parseCivil(input.endDate) : null,
        nextRunAt: startDate,
      },
    });
    await this.materialize(workspaceId);
    return { ok: true };
  }

  /** Vale para os próximos lançamentos; os já criados ficam como estão. */
  async update(auth: AuthContext, id: string, input: UpdateRecurringRuleInput) {
    const { count } = await this.prisma.recurringRule.updateMany({
      where: { id, workspaceId: auth.workspaceId },
      data: { description: input.description, amountCents: BigInt(input.amountCents) },
    });
    if (!count) throw notFound();
    return { ok: true as const };
  }

  /** Apaga a regra e mantém o histórico já lançado. */
  async remove(auth: AuthContext, id: string) {
    const rule = await this.prisma.recurringRule.findFirst({
      where: { id, workspaceId: auth.workspaceId },
    });
    if (!rule) throw notFound();
    await this.prisma.$transaction([
      this.prisma.transaction.updateMany({
        where: { recurringRuleId: id },
        data: { recurringRuleId: null },
      }),
      this.prisma.recurringRule.delete({ where: { id } }),
    ]);
    return { ok: true as const };
  }

  /** Retomar vale de hoje em diante: o período pausado não é lançado depois. */
  async setActive(auth: AuthContext, id: string, active: boolean): Promise<{ ok: true }> {
    const rule = await this.prisma.recurringRule.findFirst({
      where: { id, workspaceId: auth.workspaceId },
    });
    if (!rule) {
      throw new NotFoundException({ code: 'RULE_NOT_FOUND', title: 'Recorrência não encontrada' });
    }
    if (rule.active !== active) {
      const today = todayCivil(auth.workspaceTimezone);
      await this.prisma.recurringRule.update({
        where: { id },
        data: { active, ...(active && rule.nextRunAt < today ? { nextRunAt: today } : {}) },
      });
      if (active) await this.materialize(auth.workspaceId);
    }
    return { ok: true };
  }
}

function notFound(): NotFoundException {
  return new NotFoundException({ code: 'RULE_NOT_FOUND', title: 'Recorrência não encontrada' });
}

/** Primeira data ainda não lançada (depois de hoje ou de `nextRunAt`). */
function nextDate(
  rule: Parameters<typeof occurrencesBetween>[0] & { nextRunAt: Date },
  today: Date,
): string | null {
  const from = rule.nextRunAt > today ? rule.nextRunAt : addDays(today, 1);
  const [next] = occurrencesBetween(rule, from, addDays(from, 370));
  return next ? toISO(next) : null;
}
