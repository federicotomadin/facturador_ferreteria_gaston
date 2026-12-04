import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { MovementType } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateStockMovementDto } from './dto/create-stock-movement.dto.js';
import type { ListLowStockDto } from './dto/list-low-stock.dto.js';
import type { ListMovementsDto } from './dto/list-movements.dto.js';

export interface StockMovementRow {
  id: number;
  type: MovementType;
  quantity: number;
  stockAfter: number;
  note: string | null;
  remitoNumber: string | null;
  supplierName: string | null;
  createdAt: Date;
  userName: string | null;
}

export interface LowStockProduct {
  id: number;
  code: string;
  description: string;
  stock: number;
  minStock: number;
  categoryName: string | null;
}

@Injectable()
export class StockService {
  constructor(private readonly prisma: PrismaService) {}

  async listLowStock({ limit }: ListLowStockDto): Promise<LowStockProduct[]> {
    const rows = await this.prisma.$queryRaw<
      (LowStockProduct & { stock: number })[]
    >`
      SELECT p."id", p."code", p."description", p."stock"::float8 AS "stock", p."minStock",
             c."name" AS "categoryName"
      FROM "Product" p
      LEFT JOIN "Category" c ON c."id" = p."categoryId"
      WHERE p."active" AND p."stock" <= p."minStock"
      ORDER BY p."stock" - p."minStock", p."description"
      LIMIT ${limit}
    `;
    return rows;
  }

  async listMovements(query: ListMovementsDto) {
    const where = { productId: query.productId };
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        select: {
          id: true,
          type: true,
          quantity: true,
          stockAfter: true,
          note: true,
          remitoNumber: true,
          supplierName: true,
          createdAt: true,
          user: { select: { name: true } },
        },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return {
      items: items.map((m) => ({
        id: m.id,
        type: m.type,
        quantity: m.quantity.toNumber(),
        stockAfter: m.stockAfter.toNumber(),
        note: m.note,
        remitoNumber: m.remitoNumber,
        supplierName: m.supplierName,
        createdAt: m.createdAt,
        userName: m.user?.name ?? null,
      })),
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async createMovement(dto: CreateStockMovementDto, userId: number) {
    const qty = new Prisma.Decimal(dto.quantity);
    if (dto.type === MovementType.ENTRY && qty.lte(0)) {
      throw new BadRequestException('Entry quantity must be positive');
    }
    if (dto.type === MovementType.ADJUSTMENT && qty.eq(0)) {
      throw new BadRequestException('Adjustment quantity cannot be zero');
    }

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: dto.productId, active: true },
        select: { id: true, stock: true },
      });
      if (!product) throw new NotFoundException(`Product ${dto.productId} not found or inactive`);

      const nextStock = product.stock.add(qty);
      if (nextStock.lt(0)) {
        throw new ConflictException('Insufficient stock for this adjustment');
      }

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { stock: nextStock },
        select: { id: true, code: true, description: true, stock: true, minStock: true },
      });

      const remito = dto.remitoNumber?.trim() || null;
      const supplierName =
        dto.type === MovementType.ENTRY ? dto.supplierName?.trim() || null : null;
      const movement = await tx.stockMovement.create({
        data: {
          productId: product.id,
          type: dto.type,
          quantity: qty,
          stockAfter: nextStock,
          note: dto.note?.trim() || null,
          remitoNumber: dto.type === MovementType.ENTRY ? remito : null,
          supplierName,
          userId,
        },
        select: {
          id: true,
          type: true,
          quantity: true,
          stockAfter: true,
          note: true,
          remitoNumber: true,
          supplierName: true,
          createdAt: true,
        },
      });

      return {
        product: {
          id: updated.id,
          code: updated.code,
          description: updated.description,
          stock: updated.stock.toNumber(),
          minStock: updated.minStock,
        },
        movement: {
          id: movement.id,
          type: movement.type,
          quantity: movement.quantity.toNumber(),
          stockAfter: movement.stockAfter.toNumber(),
          note: movement.note,
          remitoNumber: movement.remitoNumber,
          supplierName: movement.supplierName,
          createdAt: movement.createdAt,
        },
      };
    });
  }
}