import { StockMovementType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  Max,
} from 'class-validator';

// Query string of GET /inventory/movements
export class MovementQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  productId?: number;

  @IsOptional()
  @IsEnum(StockMovementType, { message: 'Unknown movement type' })
  type?: StockMovementType;

  @IsOptional()
  @IsDateString({}, { message: 'from must be a date' })
  from?: string;

  @IsOptional()
  @IsDateString({}, { message: 'to must be a date' })
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  @Max(5000)
  limit?: number;
}

// Query string of GET /inventory/ledger
export class LedgerQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'productId is required' })
  @IsPositive()
  productId: number;

  @IsOptional()
  @IsDateString({}, { message: 'from must be a date' })
  from?: string;

  @IsOptional()
  @IsDateString({}, { message: 'to must be a date' })
  to?: string;
}
