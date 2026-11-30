import { Body, Controller, Get, Post, Query, UnauthorizedException } from '@nestjs/common';
import { Role } from '../generated/prisma/enums.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CreateStockMovementDto } from './dto/create-stock-movement.dto.js';
import { ListLowStockDto } from './dto/list-low-stock.dto.js';
import { ListMovementsDto } from './dto/list-movements.dto.js';
import { StockService } from './stock.service.js';

@Controller('stock')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @Get('low')
  listLowStock(@Query() query: ListLowStockDto) {
    return this.stock.listLowStock(query);
  }

  @Get('movements')
  listMovements(@Query() query: ListMovementsDto) {
    return this.stock.listMovements(query);
  }

  @Post('movements')
  @Roles(Role.ADMIN)
  createMovement(@CurrentUser() user: AuthUser | undefined, @Body() dto: CreateStockMovementDto) {
    if (!user) throw new UnauthorizedException();
    return this.stock.createMovement(dto, user.id);
  }
}