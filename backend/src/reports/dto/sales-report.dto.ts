import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class SalesReportDto {
  /** Inclusive start in UTC (YYYY-MM-DD). Defaults to 7 days ago in America/Argentina/Buenos_Aires. */
  @IsOptional()
  from?: string;

  /** Exclusive end date (YYYY-MM-DD), defaults to tomorrow in Argentina. */
  @IsOptional()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  days?: number;
}