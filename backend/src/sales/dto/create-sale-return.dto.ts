
import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsPositive,
  IsOptional,
  MaxLength,
  IsArray,
  ArrayMinSize,
  ValidateNested,
} from 'class-validator';

import { Type } from 'class-transformer';

class CreateSaleReturnItemDto {
  @IsInt()
  @IsPositive({ message: 'Sale item ID must be positive' })
  saleItemId: number;

  @IsInt()
  @IsPositive({ message: 'Return quantity must be greater than zero' })
  quantity: number;
}

export class CreateSaleReturnDto {
  @IsString()
  @IsNotEmpty({ message: 'Return number is required' })
  @MaxLength(50)
  returnNumber: string;

  @IsInt()
  @IsPositive({ message: 'Sale ID must be positive' })
  saleId: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1, {
    message: 'A return must contain at least one product',
  })
  @ValidateNested({ each: true })
  @Type(() => CreateSaleReturnItemDto)
  items: CreateSaleReturnItemDto[];
}
