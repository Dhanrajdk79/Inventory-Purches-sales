import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

// Body of the cancel endpoints for purchases and sales.
export class CancelDto {
  @IsString()
  @IsNotEmpty({ message: 'A cancellation reason is required' })
  @Matches(/\S/, { message: 'Reason cannot contain only spaces' })
  @MaxLength(200, { message: 'Reason cannot exceed 200 characters' })
  reason: string;
}
