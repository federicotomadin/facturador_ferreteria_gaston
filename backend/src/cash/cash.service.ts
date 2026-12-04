import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PaymentMethod, SaleStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { addDays, rangeBounds, zonedToday } from '../reports/report-dates.js';
import type { ArqueoQueryDto } from './dto/arqueo-query.dto.js';
import type { CreateCashWithdrawalDto } from './dto/create-cash-withdrawal.dto.js';

@Injectable()
export class CashService {
  constructor(private readonly prisma: PrismaService) {}

  async arqueo(dto: ArqueoQueryDto) {
    const day = dto.date ?? zonedToday();
    const fromDay = day;
    const toDay = addDays(day, 1);
    const { from, to } = rangeBounds(fromDay, toDay);

    const saleWhere = {
      status: SaleStatus.COMPLETED,
      createdAt: { gte: from, lt: to },
    } as const;

    const [sales, withdrawals, cashAgg, transferAgg] = await Promise.all([
      this.prisma.sale.findMany({
        where: saleWhere,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          total: true,
          paymentMethod: true,
          createdAt: true,
          user: { select: { name: true } },
        },
      }),
      this.prisma.cashWithdrawal.findMany({
        where: { createdAt: { gte: from, lt: to } },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          amount: true,
          beneficiaryName: true,
          note: true,
          createdAt: true,
          user: { select: { name: true } },
        },
      }),
      this.prisma.sale.aggregate({
        where: { ...saleWhere, paymentMethod: PaymentMethod.CASH },
        _count: true,
        _sum: { total: true },
      }),
      this.prisma.sale.aggregate({
        where: { ...saleWhere, paymentMethod: PaymentMethod.DIGITAL_TRANSFER },
        _count: true,
        _sum: { total: true },
      }),
    ]);

    const cashSalesTotal = cashAgg._sum.total ?? new Prisma.Decimal(0);
    const transferSalesTotal = transferAgg._sum.total ?? new Prisma.Decimal(0);
    const withdrawalsTotal = withdrawals.reduce(
      (sum, w) => sum.add(w.amount),
      new Prisma.Decimal(0),
    );
    const totalSales = cashSalesTotal.add(transferSalesTotal);

    return {
      date: day,
      saleCount: sales.length,
      totalSales: totalSales.toString(),
      cashSalesTotal: cashSalesTotal.toString(),
      cashSaleCount: cashAgg._count,
      transferSalesTotal: transferSalesTotal.toString(),
      transferSaleCount: transferAgg._count,
      withdrawalsTotal: withdrawalsTotal.toString(),
      /** Cash collected in sales minus withdrawals recorded that day */
      expectedCashInDrawer: cashSalesTotal.sub(withdrawalsTotal).toString(),
      sales: sales.map((s) => ({
        id: s.id,
        total: s.total.toString(),
        paymentMethod: s.paymentMethod,
        createdAt: s.createdAt,
        userName: s.user?.name ?? null,
      })),
      withdrawals: withdrawals.map((w) => ({
        id: w.id,
        amount: w.amount.toString(),
        beneficiaryName: w.beneficiaryName,
        note: w.note,
        createdAt: w.createdAt,
        userName: w.user?.name ?? null,
      })),
    };
  }

  createWithdrawal(dto: CreateCashWithdrawalDto, userId: number) {
    return this.prisma.cashWithdrawal.create({
      data: {
        amount: new Prisma.Decimal(dto.amount),
        beneficiaryName: dto.beneficiaryName.trim(),
        note: dto.note?.trim() || null,
        userId,
      },
      select: {
        id: true,
        amount: true,
        beneficiaryName: true,
        note: true,
        createdAt: true,
      },
    });
  }
}