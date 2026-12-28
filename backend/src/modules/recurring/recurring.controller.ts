import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  createRecurringRuleSchema,
  idParamSchema,
  type CreateRecurringRuleInput,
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
