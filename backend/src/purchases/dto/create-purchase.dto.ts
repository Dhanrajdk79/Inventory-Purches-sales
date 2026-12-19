
import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsNumber,
  IsPositive,
  IsOptional,
  MaxLength,
  Min,
  IsArray,
  ValidateNested,
  ArrayMinSize,
  IsDateString,
} from 'class-validator';

import { Type } from 'class-transformer';

class CreatePurchaseItemDto {
  @IsInt()
  @IsPositive({ message: 'Product ID must be positive' })
  productId: number;

  @IsInt()
  @IsPositive({ message: 'Quantity must be greater than zero' })
  quantity: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Purchase price cannot be negative' })
  purchasePrice: number;
}

export class CreatePurchaseDto {
  @IsString()
  @IsNotEmpty({ message: 'Purchase number is required' })
  @MaxLength(50)
  purchaseNumber: string;

  @IsInt()
  @IsPositive({ message: 'Supplier ID must be positive' })
  supplierId: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  // Expected delivery date (ISO date, e.g. 2026-12-24).
  @IsOptional()
  @IsDateString({}, { message: 'Expected date must be a valid date' })
  expectedDate?: string;

  @IsArray()
  @ArrayMinSize(1, {
    message: 'A purchase must contain at least one product',
  })
  @ValidateNested({ each: true })
  @Type(() => CreatePurchaseItemDto)
  items: CreatePurchaseItemDto[];
}
