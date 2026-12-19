import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { PurchasesService } from './purchases.service';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { ReceivePurchaseDto } from './dto/receive-purchase.dto';
import { CancelDto } from '../common/dto/cancel.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PasswordChangeGuard } from '../auth/guards/password-change.guard';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator';

@Controller('purchases')
@UseGuards(JwtAuthGuard, PasswordChangeGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
export class PurchasesController {
  constructor(private purchasesService: PurchasesService) {}

  // Get all purchases
  @Get()
  findAll() {
    return this.purchasesService.findAll();
  }

  // Get purchase by ID
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.purchasesService.findOne(id);
  }

  // Create purchase order
  @Post()
  create(
    @Body() createPurchaseDto: CreatePurchaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.purchasesService.create(createPurchaseDto, user.id);
  }

  // Receive goods: everything outstanding, or the given lines (partial)
  @Patch(':id/receive')
  receivePurchase(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReceivePurchaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.purchasesService.receivePurchase(id, dto ?? {}, user.id);
  }

  // Cancel a pending purchase / close a partially received one
  @Patch(':id/cancel')
  cancelPurchase(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.purchasesService.cancelPurchase(id, dto, user.id);
  }
}
