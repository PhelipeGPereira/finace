import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { Public } from '../auth/decorators';

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('health')
  health() {
    return { status: 'ok', uptime: Math.round(process.uptime()) };
  }

  @Public()
  @Get('ready')
  async ready() {
    const database = await this.prisma.ping();
    if (!database) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        title: 'Banco de dados indisponível',
      });
    }
    return { status: 'ready', database };
  }
}
