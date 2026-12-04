import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { MovementType } from '../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateStockMovementDto {
  @IsInt()
  @Min(1)
  productId: number;

  @IsIn([MovementType.ENTRY, MovementType.ADJUSTMENT])
  type: typeof MovementType.ENTRY | typeof MovementType.ADJUSTMENT;

  /** ENTRY: must be positive. ADJUSTMENT: any non-zero delta (positive or negative). */
  @IsNumber({ maxDecimalPlaces: 3, allowNaN: false, allowInfinity: false })
  @Max(1_000_000)
  @Min(-1_000_000)
  quantity: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  remitoNumber?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  supplierName?: string;
}