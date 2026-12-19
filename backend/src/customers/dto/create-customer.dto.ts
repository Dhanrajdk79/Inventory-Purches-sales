
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEmail,
  MaxLength,
  Matches,
} from 'class-validator';

export class CreateCustomerDto {
  @IsString()
  @IsNotEmpty({ message: 'Customer name is required' })
  @Matches(/\S/, {
    message: 'Customer name cannot contain only spaces',
  })
  @MaxLength(100, {
    message: 'Customer name cannot exceed 100 characters',
  })
  name: string;

  @IsOptional()
  @IsEmail({}, {
    message: 'Please provide a valid email address',
  })
  @MaxLength(100, {
    message: 'Email cannot exceed 100 characters',
  })
  email?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s()]{7,20}$/, {
    message: 'Please provide a valid phone number',
  })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300, {
    message: 'Address cannot exceed 300 characters',
  })
  address?: string;
}
