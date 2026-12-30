import { Controller, Delete, Get, NotFoundException, Post } from '@nestjs/common';
import {
  createGoalSchema,
  goalEntrySchema,
  idParamSchema,
  parseCivil,
  todayCivil,
  toISO,
  type CreateGoalInput,
  type GoalDto,
  type GoalEntryInput,
} from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZBody, ZParam } from '../../core/http/zod.decorators';
import { PrismaService } from '../../core/prisma/prisma.module';

/** Metas são um registro de acompanhamento: guardar aqui não move dinheiro entre contas. */
@Controller('goals')
export class GoalsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentAuth() auth: AuthContext): Promise<GoalDto[]> {
    const goals = await this.prisma.goal.findMany({
      where: { workspaceId: auth.workspaceId },
      include: { contributions: true },
      orderBy: { createdAt: 'asc' },
    });
    return goals.map((goal) => ({
      id: goal.id,
      name: goal.name,
      targetCents: Number(goal.targetCents),
      savedCents: goal.contributions.reduce((sum, c) => sum + Number(c.amountCents), 0),
      targetDate: goal.targetDate ? toISO(goal.targetDate) : null,
    }));
  }

  @Post()
  async create(@CurrentAuth() auth: AuthContext, @ZBody(createGoalSchema) body: CreateGoalInput) {
    await this.prisma.goal.create({
      data: {
        workspaceId: auth.workspaceId,
        name: body.name,
        targetCents: BigInt(body.targetCents),
        targetDate: body.targetDate ? parseCivil(body.targetDate) : null,
      },
    });
    return { ok: true };
  }

  @Post(':id/entries')
  async addEntry(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
    @ZBody(goalEntrySchema) body: GoalEntryInput,
  ) {
    await this.find(auth, params.id);
    await this.prisma.goalContribution.create({
      data: {
        goalId: params.id,
        amountCents: BigInt(body.amountCents),
        date: todayCivil(auth.workspaceTimezone),
      },
    });
    return { ok: true };
  }

  @Delete(':id')
  async remove(@CurrentAuth() auth: AuthContext, @ZParam(idParamSchema) params: { id: string }) {
    await this.find(auth, params.id);
    await this.prisma.goal.delete({ where: { id: params.id } });
    return { ok: true };
  }

  private async find(auth: AuthContext, id: string): Promise<void> {
    const goal = await this.prisma.goal.findFirst({
      where: { id, workspaceId: auth.workspaceId },
    });
    if (!goal) {
      throw new NotFoundException({ code: 'GOAL_NOT_FOUND', title: 'Meta não encontrada' });
    }
  }
}
