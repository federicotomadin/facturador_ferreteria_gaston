import {
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { Role } from '../generated/prisma/enums.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { SalesReportDto } from './dto/sales-report.dto.js';
import { StockReportDto } from './dto/stock-report.dto.js';
import { ReportsService } from './reports.service.js';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('stock')
  @Roles(Role.ADMIN)
  stock(@Query() query: StockReportDto) {
    return this.reports.stockReport(query);
  }

  @Get('sales')
  @Roles(Role.ADMIN)
  sales(@Query() query: SalesReportDto) {
    return this.reports.salesReport(query);
  }

  @Post('weekly-email/send')
  @Roles(Role.ADMIN)
  sendWeekly() {
    return this.reports.sendWeeklyReport(true);
  }

  @Public()
  @Post('weekly-email/dispatch')
  dispatch(@Headers('x-cron-secret') secret: string | undefined) {
    if (!this.reports.validateCronSecret(secret)) throw new UnauthorizedException();
    return this.reports.sendWeeklyReport(false);
  }
}