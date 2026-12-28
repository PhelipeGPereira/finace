import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { DashboardController } from './dashboard.controller';

@Module({ imports: [AccountsModule], controllers: [DashboardController] })
export class DashboardModule {}
