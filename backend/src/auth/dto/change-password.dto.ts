import {
  IsString,
  MinLength,
  MaxLength,
} from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  currentPassword: string;

  @IsString()
  @MinLength(8, {
    message: 'New password must be at least 8 characters long',
  })
  @MaxLength(72, {
    message: 'New password cannot exceed 72 characters',
  })
  newPassword: string;

  @IsString()
  @MinLength(8)
  confirmPassword: string;
}