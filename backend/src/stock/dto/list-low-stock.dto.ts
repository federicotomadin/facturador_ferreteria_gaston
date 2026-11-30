import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class ListLowStockDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit = 50;
}