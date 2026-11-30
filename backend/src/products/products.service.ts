import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateProductDto } from './dto/create-product.dto.js';
import type { ListProductsDto } from './dto/list-products.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';
import { normalizeCode } from './product-code.js';

const productSelect = {
  id: true,
  code: true,
  description: true,
  salePrice: true,
  costPrice: true,
  stock: true,
  minStock: true,
  active: true,
  categoryId: true,
  category: { select: { name: true } },
} as const;

export interface ProductCatalogItem {
  id: number;
  code: string;
  description: string;
  salePrice: string;
  costPrice: string | null;
  stock: number;
  minStock: number;
  active: boolean;
  categoryId: number | null;
  categoryName: string | null;
}

export interface ProductSearchResult {
  id: number;
  code: string;
  description: string;
  salePrice: Prisma.Decimal;
  // Cast to float8 in SQL: up to 3 decimals fit exactly and the JSON gets a number, not a string
  stock: number;
  minStock: number;
  categoryName: string | null;
}

const MAX_TERMS = 6;

const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Matches an exact or partial code (what the scanner sends) or every word of the
   * description, ignoring case and accents. Exact code matches come first.
   */
  search(query: string, limit: number): Promise<ProductSearchResult[]> {
    const code = normalizeCode(query);
    const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, MAX_TERMS);
    const descriptionMatches = terms.map(
      (term) => Prisma.sql`unaccent(p."description") ILIKE unaccent(${`%${escapeLike(term)}%`})`,
    );

    return this.prisma.$queryRaw<ProductSearchResult[]>`
      SELECT p."id", p."code", p."description", p."salePrice", p."stock"::float8 AS "stock", p."minStock",
             c."name" AS "categoryName"
      FROM "Product" p
      LEFT JOIN "Category" c ON c."id" = p."categoryId"
      WHERE p."active"
        AND (p."code" LIKE ${`${escapeLike(code)}%`} OR (${Prisma.join(descriptionMatches, ' AND ')}))
      ORDER BY (p."code" = ${code}) DESC, p."description"
      LIMIT ${limit}
    `;
  }

  /** Creates a product (e.g. a scanned code that isn't in the catalog yet) with its opening stock. */
  async create(dto: CreateProductDto): Promise<ProductSearchResult> {
    const stock = new Prisma.Decimal(dto.stock);
    try {
      const product = await this.prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
            code: dto.code,
            description: dto.description,
            stock,
            costPrice: dto.costPrice === undefined ? null : new Prisma.Decimal(dto.costPrice),
            salePrice: new Prisma.Decimal(dto.salePrice ?? 0),
            minStock: dto.minStock,
            categoryId: dto.categoryId,
          },
          select: {
            id: true,
            code: true,
            description: true,
            salePrice: true,
            stock: true,
            minStock: true,
            category: { select: { name: true } },
          },
        });
        if (stock.gt(0)) {
          await tx.stockMovement.create({
            data: { productId: created.id, type: 'ENTRY', quantity: stock, stockAfter: stock, note: 'New product' },
          });
        }
        return created;
      });
      const { category, ...rest } = product;
      return { ...rest, stock: product.stock.toNumber(), categoryName: category?.name ?? null };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException(`Product code ${dto.code} already exists`);
        if (error.code === 'P2003') throw new BadRequestException(`Category ${dto.categoryId} not found`);
      }
      throw error;
    }
  }

  listCategories() {
    return this.prisma.category.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } });
  }

  async list(dto: ListProductsDto) {
    const skip = (dto.page - 1) * dto.limit;
    if (dto.lowStockOnly) {
      return this.listLowStockCatalog(dto, skip);
    }

    const where: Prisma.ProductWhereInput = {
      ...(dto.includeInactive ? {} : { active: true }),
      ...(dto.categoryId ? { categoryId: dto.categoryId } : {}),
    };
    const query = dto.q?.trim();
    if (query) {
      where.OR = [
        { code: { contains: normalizeCode(query), mode: 'insensitive' } },
        { description: { contains: query, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: dto.limit,
        orderBy: { description: 'asc' },
        select: productSelect,
      }),
      this.prisma.product.count({ where }),
    ]);

    return this.paginated(rows, dto.page, dto.limit, total);
  }

  private async listLowStockCatalog(dto: ListProductsDto, skip: number) {
    const query = dto.q?.trim();
    const codeLike = query ? `%${escapeLike(normalizeCode(query))}%` : null;
    const descLike = query ? `%${escapeLike(query)}%` : null;

    const rows = await this.prisma.$queryRaw<(ProductCatalogItem & { total: bigint })[]>`
      SELECT p."id", p."code", p."description", p."salePrice"::text, p."costPrice"::text,
             p."stock"::float8 AS "stock", p."minStock", p."active", p."categoryId",
             c."name" AS "categoryName", COUNT(*) OVER() AS "total"
      FROM "Product" p
      LEFT JOIN "Category" c ON c."id" = p."categoryId"
      WHERE p."active" AND p."stock" <= p."minStock"
        ${dto.categoryId ? Prisma.sql`AND p."categoryId" = ${dto.categoryId}` : Prisma.empty}
        ${codeLike && descLike ? Prisma.sql`AND (p."code" ILIKE ${codeLike} OR p."description" ILIKE ${descLike})` : Prisma.empty}
      ORDER BY p."stock" - p."minStock", p."description"
      OFFSET ${skip} LIMIT ${dto.limit}
    `;

    const total = rows.length ? Number(rows[0].total) : 0;
    const items = rows.map(({ total: _t, ...row }) => row);
    return this.paginatedRaw(items, dto.page, dto.limit, total);
  }

  async findOne(id: number): Promise<ProductCatalogItem> {
    const product = await this.prisma.product.findUnique({ where: { id }, select: productSelect });
    if (!product) throw new NotFoundException(`Product ${id} not found`);
    return this.toCatalogItem(product);
  }

  async update(id: number, dto: UpdateProductDto, userId?: number): Promise<ProductCatalogItem> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.product.findUnique({
          where: { id },
          select: { id: true, stock: true },
        });
        if (!existing) throw new NotFoundException(`Product ${id} not found`);

        const data: Prisma.ProductUpdateInput = {};
        if (dto.description !== undefined) data.description = dto.description;
        if (dto.salePrice !== undefined) data.salePrice = new Prisma.Decimal(dto.salePrice);
        if (dto.costPrice !== undefined) {
          data.costPrice = dto.costPrice === null ? null : new Prisma.Decimal(dto.costPrice);
        }
        if (dto.minStock !== undefined) data.minStock = dto.minStock;
        if (dto.active !== undefined) data.active = dto.active;
        if (dto.categoryId !== undefined) {
          data.category =
            dto.categoryId === null ? { disconnect: true } : { connect: { id: dto.categoryId } };
        }
        if (dto.stock !== undefined) {
          const target = new Prisma.Decimal(dto.stock);
          const delta = target.sub(existing.stock);
          if (!delta.isZero()) {
            data.stock = target;
          }
        }

        const product = await tx.product.update({ where: { id }, data, select: productSelect });

        if (dto.stock !== undefined) {
          const target = new Prisma.Decimal(dto.stock);
          const delta = target.sub(existing.stock);
          if (!delta.isZero()) {
            await tx.stockMovement.create({
              data: {
                productId: id,
                type: 'ADJUSTMENT',
                quantity: delta,
                stockAfter: target,
                note: 'Stock updated from product edit',
                userId: userId ?? null,
              },
            });
          }
        }

        return this.toCatalogItem(product);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new BadRequestException(`Category ${dto.categoryId} not found`);
      }
      throw error;
    }
  }

  private paginated(
    rows: Prisma.ProductGetPayload<{ select: typeof productSelect }>[],
    page: number,
    limit: number,
    total: number,
  ) {
    return {
      items: rows.map((r) => this.toCatalogItem(r)),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  private paginatedRaw(items: ProductCatalogItem[], page: number, limit: number, total: number) {
    return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  private toCatalogItem(product: Prisma.ProductGetPayload<{ select: typeof productSelect }>): ProductCatalogItem {
    return {
      id: product.id,
      code: product.code,
      description: product.description,
      salePrice: product.salePrice.toString(),
      costPrice: product.costPrice?.toString() ?? null,
      stock: product.stock.toNumber(),
      minStock: product.minStock,
      active: product.active,
      categoryId: product.categoryId,
      categoryName: product.category?.name ?? null,
    };
  }
}
