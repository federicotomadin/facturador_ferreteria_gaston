import { IsOptional, Matches } from 'class-validator';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ArqueoQueryDto {
  /** Calendar day in Argentina (YYYY-MM-DD). Defaults to today. */
  @IsOptional()
  @Matches(ISO_DATE)
  date?: string;
}