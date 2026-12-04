import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../generated/prisma/client.js';
import { PaymentMethod, Role, SaleStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MailService } from '../mail/mail.service.js';
import { addDays, defaultSalesRange, rangeBounds, zonedToday } from './report-dates.js';
import { StockReportDto, StockReportScope } from './dto/stock-report.dto.js';
import type { SalesReportDto } from './dto/sales-report.dto.js';

export interface StockReportRow {
  code: string;
  description: string;
  categoryName: string | null;
  stock: number;
  minStock: number;
  salePrice: string;
}

export interface SalesReportLine {
  productId: number;
  code: string;
  description: string;
  quantity: number;
  subtotal: string;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  async stockReport(dto: StockReportDto) {
    const scope = dto.scope ?? StockReportScope.LOW;
    const query = { ...dto, scope };
    if (scope === StockReportScope.CATEGORY && !dto.categoryId) {
      throw new BadRequestException('categoryId is required for category scope');
    }

    const rows = await this.queryStockRows(query);
    return {
      generatedAt: new Date().toISOString(),
      scope,
      categoryId: dto.categoryId ?? null,
      rowCount: rows.length,
      rows,
    };
  }

  private queryStockRows(dto: StockReportDto): Promise<StockReportRow[]> {
    const categoryFilter =
      dto.scope === StockReportScope.CATEGORY && dto.categoryId
        ? Prisma.sql`AND p."categoryId" = ${dto.categoryId}`
        : Prisma.empty;
    const lowFilter =
      dto.scope === StockReportScope.LOW
        ? Prisma.sql`AND p."stock" <= p."minStock"`
        : Prisma.empty;

    return this.prisma.$queryRaw<StockReportRow[]>`
      SELECT p."code", p."description", c."name" AS "categoryName",
             p."stock"::float8 AS "stock", p."minStock", p."salePrice"::text AS "salePrice"
      FROM "Product" p
      LEFT JOIN "Category" c ON c."id" = p."categoryId"
      WHERE p."active" ${categoryFilter} ${lowFilter}
      ORDER BY COALESCE(c."name", ''), p."description"
      LIMIT 10000
    `;
  }

  async salesReport(dto: SalesReportDto) {
    const days = dto.days ?? 7;
    let fromDay: string;
    let toDay: string;
    let labelTo: string;

    if (dto.from && dto.to) {
      fromDay = dto.from;
      toDay = dto.to;
      labelTo = addDays(toDay, -1);
    } else {
      const defaults = defaultSalesRange(days);
      fromDay = defaults.fromDay;
      toDay = defaults.toDay;
      labelTo = defaults.labelTo;
    }

    const { from, to } = rangeBounds(fromDay, toDay);

    const [aggregate, lowStock] = await Promise.all([
      this.prisma.$transaction(async (tx) => {
        const baseWhere = { status: SaleStatus.COMPLETED, createdAt: { gte: from, lt: to } };
        const totals = await tx.sale.aggregate({
          where: baseWhere,
          _count: true,
          _sum: { total: true },
        });
        const cashTotals = await tx.sale.aggregate({
          where: { ...baseWhere, paymentMethod: PaymentMethod.CASH },
          _count: true,
          _sum: { total: true },
        });
        const transferTotals = await tx.sale.aggregate({
          where: { ...baseWhere, paymentMethod: PaymentMethod.DIGITAL_TRANSFER },
          _count: true,
          _sum: { total: true },
        });

        const lines = await tx.$queryRaw<
          (SalesReportLine & { quantity: number })[]
        >`
          SELECT si."productId", p."code", p."description",
                 SUM(si."quantity")::float8 AS "quantity",
                 SUM(si."subtotal")::text AS "subtotal"
          FROM "SaleItem" si
          INNER JOIN "Sale" s ON s."id" = si."saleId"
          INNER JOIN "Product" p ON p."id" = si."productId"
          WHERE s."status" = 'COMPLETED' AND s."createdAt" >= ${from} AND s."createdAt" < ${to}
          GROUP BY si."productId", p."code", p."description"
          ORDER BY SUM(si."subtotal") DESC
        `;

        return {
          saleCount: totals._count,
          totalAmount: totals._sum.total?.toString() ?? '0',
          cashAmount: cashTotals._sum.total?.toString() ?? '0',
          cashSaleCount: cashTotals._count,
          transferAmount: transferTotals._sum.total?.toString() ?? '0',
          transferSaleCount: transferTotals._count,
          lines,
        };
      }),
      this.queryStockRows({ scope: StockReportScope.LOW }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      period: { from: fromDay, to: labelTo },
      saleCount: aggregate.saleCount,
      totalAmount: aggregate.totalAmount,
      cashAmount: aggregate.cashAmount,
      cashSaleCount: aggregate.cashSaleCount,
      transferAmount: aggregate.transferAmount,
      transferSaleCount: aggregate.transferSaleCount,
      lines: aggregate.lines,
      lowStock,
    };
  }

  async sendWeeklyReport(manual = false) {
    const summary = await this.salesReport({ days: 7 });
    const recipients = await this.reportRecipients();
    if (!recipients.length) {
      throw new BadRequestException('No recipients configured for the weekly report');
    }

    const html = this.weeklyHtml(summary);
    const subject = `Resumen semanal — Ferretería Gastón (${summary.period.from} a ${summary.period.to})`;
    const results = await Promise.all(recipients.map((email) => this.mail.sendReport(email, subject, html)));

    if (!results.some(Boolean)) {
      throw new ServiceUnavailableException('Could not send the report. Configure Brevo.');
    }
    return { sent: results.filter(Boolean).length, recipients: recipients.length, manual };
  }

  private async reportRecipients(): Promise<string[]> {
    const override = this.config.get<string>('WEEKLY_REPORT_EMAIL')?.trim();
    if (override) {
      return override
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
    }
    const admins = await this.prisma.user.findMany({
      where: { role: Role.ADMIN, active: true },
      select: { email: true },
    });
    return admins.map((u) => u.email);
  }

  private weeklyHtml(summary: Awaited<ReturnType<ReportsService['salesReport']>>) {
    const money = (s: string) => Number(s).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
    const topLines = summary.lines
      .slice(0, 30)
      .map(
        (l) =>
          `<tr><td>${l.code}</td><td>${escapeHtml(l.description)}</td><td align="right">${l.quantity}</td><td align="right">${money(l.subtotal)}</td></tr>`,
      )
      .join('');
    const rest =
      summary.lines.length > 30
        ? `<p>… y ${summary.lines.length - 30} productos más (ver el sistema).</p>`
        : '';
    const low = summary.lowStock
      .slice(0, 40)
      .map(
        (p) =>
          `<li><strong>${p.code}</strong> ${escapeHtml(p.description)} — quedan ${p.stock} (mín. ${p.minStock})</li>`,
      )
      .join('');

    return `
      <h2>Resumen de ventas</h2>
      <p>Período: ${summary.period.from} al ${summary.period.to}</p>
      <p><strong>${summary.saleCount}</strong> ventas · Total referencial: <strong>${money(summary.totalAmount)}</strong></p>
      <p>Efectivo: <strong>${money(summary.cashAmount)}</strong> (${summary.cashSaleCount} ventas) · Transferencia: <strong>${money(summary.transferAmount)}</strong> (${summary.transferSaleCount} ventas)</p>
      <h3>Productos vendidos</h3>
      <table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse">
        <tr><th>Código</th><th>Producto</th><th>Cant.</th><th>Subtotal</th></tr>
        ${topLines || '<tr><td colspan="4">Sin ventas en el período</td></tr>'}
      </table>
      ${rest}
      <h3>A reponer (bajo mínimo)</h3>
      <ul>${low || '<li>Ninguno</li>'}</ul>
      <p style="color:#666;font-size:12px">Generado el ${zonedToday()}. Totales informativos.</p>
    `;
  }

  validateCronSecret(secret: string | undefined) {
    const expected = this.config.get<string>('CRON_SECRET')?.trim();
    if (!expected || secret !== expected) return false;
    return true;
  }
}

function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}