import { Controller, Get } from '@nestjs/common';
import { dashboardQuerySchema, type DashboardDto, type DashboardQuery } from '@finace/shared';
import { CurrentAuth } from '../../core/auth/decorators';
import type { AuthContext } from '../../core/auth/auth.types';
import { ZQuery } from '../../core/http/zod.decorators';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  overview(
    @CurrentAuth() auth: AuthContext,
    @ZQuery(dashboardQuerySchema) query: DashboardQuery,
  ): Promise<DashboardDto> {
    return this.dashboard.overview(auth, query);
  }
}
