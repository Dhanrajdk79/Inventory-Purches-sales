import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsNumber,
  IsPositive,
  IsOptional,
  MaxLength,
  IsArray,
  ArrayMinSize,
  ValidateNested,
} from 'class-validator';

import { Type } from 'class-transformer';

class CreateSaleItemDto {
  @IsInt()
  @IsPositive({ message: 'Product ID must be positive' })
  productId: number;

  @IsInt()
  @IsPositive({ message: 'Quantity must be greater than zero' })
  quantity: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Selling price must be greater than zero' })
  sellingPrice: number;
}

export class CreateSaleDto {
  @IsString()
  @IsNotEmpty({ message: 'Invoice number is required' })
  @MaxLength(50)
  invoiceNumber: string;

  @IsInt()
  @IsPositive({ message: 'Customer ID must be positive' })
  customerId: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1, {
    message: 'A sale must contain at least one product',
  })
  @ValidateNested({ each: true })
  @Type(() => CreateSaleItemDto)
  items: CreateSaleItemDto[];
}
