import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './core/prisma/prisma.module';
import { AuthModule } from './core/auth/auth.module';
import { AuthGuard } from './core/auth/auth.guard';
import { MembershipGuard } from './core/auth/membership.guard';
import { HealthController } from './core/health/health.controller';
import { AccountsModule } from './modules/accounts/accounts.module';
import { CardsModule } from './modules/cards/cards.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { GoalsModule } from './modules/goals/goals.module';
import { RecurringModule } from './modules/recurring/recurring.module';
import { TagsModule } from './modules/tags/tags.module';
import { TransactionsModule } from './modules/transactions/transactions.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    AccountsModule,
    CardsModule,
    GoalsModule,
    DashboardModule,
    RecurringModule,
    CategoriesModule,
    TagsModule,
    TransactionsModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    // A ordem importa: o MembershipGuard assume que a sessão já foi resolvida.
    {
      provide: APP_GUARD,
      useClass: MembershipGuard,
    },
  ],
})
export class AppModule {}
