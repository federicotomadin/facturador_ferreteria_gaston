import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CashService } from './cash.service.js';
import { ArqueoQueryDto } from './dto/arqueo-query.dto.js';
import { CreateCashWithdrawalDto } from './dto/create-cash-withdrawal.dto.js';

type AuthRequest = Request & { user: { id: number } };

@Controller('cash')
@Roles(Role.ADMIN)
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Get('arqueo')
  arqueo(@Query() query: ArqueoQueryDto) {
    return this.cash.arqueo(query);
  }

  @Post('withdrawals')
  createWithdrawal(@Body() dto: CreateCashWithdrawalDto, @Req() req: AuthRequest) {
    return this.cash.createWithdrawal(dto, req.user.id);
  }
}