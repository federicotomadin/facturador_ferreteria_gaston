import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';
import { SalesService } from './sales.service.js';

@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Post()
  create(@CurrentUser() user: AuthUser | undefined, @Body() dto: CreateSaleDto) {
    if (!user) throw new UnauthorizedException();
    return this.sales.create(dto, user.id);
  }
}
