import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class ReceiveLineDto {
  @IsInt()
  @IsPositive({ message: 'Purchase line ID must be positive' })
  purchaseItemId: number;

  @IsInt({ message: 'Received quantity must be a whole number' })
  @IsPositive({ message: 'Received quantity must be greater than zero' })
  quantity: number;
}

// Body of PATCH /purchases/:id/receive.
// No items = receive everything still outstanding.
export class ReceivePurchaseDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Give at least one line to receive' })
  @ValidateNested({ each: true })
  @Type(() => ReceiveLineDto)
  items?: ReceiveLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'Notes cannot exceed 200 characters' })
  notes?: string;
}
