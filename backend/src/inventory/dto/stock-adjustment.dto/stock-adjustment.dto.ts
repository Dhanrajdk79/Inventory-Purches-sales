
import {
  IsInt,
  IsString,
  IsNotEmpty,
  IsPositive,
  MaxLength,
  Matches,
  IsIn,
  IsOptional,
} from 'class-validator';

export class StockAdjustmentDto {
  @IsInt()
  @IsPositive({
    message: 'Product ID must be a positive number',
  })
  productId: number;

  @IsInt({
    message: 'Adjustment quantity must be a whole number',
  })
  quantity: number;

  @IsString()
  @IsNotEmpty({
    message: 'Adjustment reason is required',
  })
  @Matches(/\S/, {
    message: 'Reason cannot contain only spaces',
  })
  @MaxLength(200, {
    message: 'Reason cannot exceed 200 characters',
  })
  reason: string;

  // ADJUSTMENT (stock count correction, either direction) or
  // DAMAGE (write-off, must be negative). Defaults to ADJUSTMENT.
  @IsOptional()
  @IsIn(['ADJUSTMENT', 'DAMAGE'], {
    message: 'Type must be ADJUSTMENT or DAMAGE',
  })
  type?: 'ADJUSTMENT' | 'DAMAGE';
}
