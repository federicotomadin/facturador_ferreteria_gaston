import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

export enum StockReportScope {
  LOW = 'low',
  CATEGORY = 'category',
  FULL = 'full',
}

export class StockReportDto {
  @IsOptional()
  @IsEnum(StockReportScope)
  scope?: StockReportScope;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;
}