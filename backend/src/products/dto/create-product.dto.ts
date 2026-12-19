
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsInt,
  IsNumber,
  IsPositive,
  Min,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @IsNotEmpty({ message: 'Product name is required' })
  @MinLength(2, {
    message: 'Product name must be at least 2 characters',
  })
  @MaxLength(100, {
    message: 'Product name cannot exceed 100 characters',
  })
  name: string;

  @IsString()
  @IsNotEmpty({ message: 'SKU is required' })
  @MaxLength(50, {
    message: 'SKU cannot exceed 50 characters',
  })
  sku: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, {
    message: 'Description cannot exceed 500 characters',
  })
  description?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Selling price must be greater than zero' })
  price: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Cost price cannot be negative' })
  costPrice: number;

  @IsOptional()
  @IsInt()
  @Min(0, { message: 'Quantity cannot be negative' })
  quantity?: number;

  @IsOptional()
  @IsInt()
  @Min(0, { message: 'Minimum stock cannot be negative' })
  minStock?: number;

  // Unit of measure, e.g. pcs, kg, box, litre (defaults to pcs).
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z][A-Za-z ]{0,19}$/, {
    message: 'Unit must be 1-20 letters, e.g. pcs, kg, box',
  })
  unit?: string;

  // Warehouse / shelf location.
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Location cannot exceed 100 characters' })
  location?: string;

  // Variant label such as "Red / L"; each variant is its own SKU.
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Variant cannot exceed 100 characters' })
  variant?: string;

  @IsInt()
  @IsPositive({ message: 'Category ID must be a positive number' })
  categoryId: number;
}
