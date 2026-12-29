import { Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import {
  createRecurringRuleSchema,
  idParamSchema,
  type CreateRecurringRuleInput,
  updateRecurringRuleSchema,
  type UpdateRecurringRuleInput,
} from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZBody, ZParam } from '../../core/http/zod.decorators';
import { RecurringService } from './recurring.service';

@Controller('recurring')
export class RecurringController {
  constructor(private readonly recurring: RecurringService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext) {
    return this.recurring.list(auth);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @ZBody(createRecurringRuleSchema) body: CreateRecurringRuleInput,
  ) {
    return this.recurring.create(auth, body);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @ZParam(idParamSchema) params: { id: string },
    @ZBody(updateRecurringRuleSchema) body: UpdateRecurringRuleInput,
  ) {
    return this.recurring.update(auth, params.id, body);
  }

  @Delete(':id')
  remove(@CurrentAuth() auth: AuthContext, @ZParam(idParamSchema) params: { id: string }) {
    return this.recurring.remove(auth, params.id);
  }

  @HttpCode(200)
  @Post(':id/pause')
  pause(@CurrentAuth() auth: AuthContext, @ZParam(idParamSchema) params: { id: string }) {
    return this.recurring.setActive(auth, params.id, false);
  }

  @HttpCode(200)
  @Post(':id/resume')
  resume(@CurrentAuth() auth: AuthContext, @ZParam(idParamSchema) params: { id: string }) {
    return this.recurring.setActive(auth, params.id, true);
  }
}
