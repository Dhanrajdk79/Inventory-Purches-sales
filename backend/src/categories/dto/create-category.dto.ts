
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';

export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty({ message: 'Category name is required' })
  @Matches(/\S/, {
    message: 'Category name cannot contain only spaces',
  })
  @MinLength(2, {
    message: 'Category name must be at least 2 characters',
  })
  @MaxLength(50, {
    message: 'Category name cannot exceed 50 characters',
  })
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(200, {
    message: 'Description cannot exceed 200 characters',
  })
  description?: string;
}
