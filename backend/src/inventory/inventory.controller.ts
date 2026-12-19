import {
  Controller,
  Get,
  Post,
  Param,
  ParseIntPipe,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { InventoryService } from './inventory.service';
import { StockAdjustmentDto } from './dto/stock-adjustment.dto/stock-adjustment.dto';
import { LedgerQueryDto, MovementQueryDto } from './dto/movement-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PasswordChangeGuard } from '../auth/guards/password-change.guard';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator';

@Controller('inventory')
@UseGuards(JwtAuthGuard, PasswordChangeGuard, RolesGuard)
export class InventoryController {
  constructor(private inventoryService: InventoryService) {}

  // Current stock: on hand, reserved, available, incoming - all roles
  @Get()
  getInventory() {
    return this.inventoryService.getInventory();
  }

  // Products at or below their reorder level - all roles
  @Get('low-stock')
  getLowStockProducts() {
    return this.inventoryService.getLowStockProducts();
  }

  // Stock movement history (filters: productId, type, from, to) - all roles
  @Get('movements')
  getStockMovements(@Query() query: MovementQueryDto) {
    return this.inventoryService.getStockMovements(query);
  }

  // One stock movement - all roles
  @Get('movements/:id')
  getStockMovementById(@Param('id', ParseIntPipe) id: number) {
    return this.inventoryService.getStockMovementById(id);
  }

  // Ledger of one product with opening / closing balance - all roles
  @Get('ledger')
  getProductLedger(@Query() query: LedgerQueryDto) {
    return this.inventoryService.getProductLedger(query);
  }

  // Stock valuation - Administrator and Inventory Manager
  @Get('valuation')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  getValuation() {
    return this.inventoryService.getValuation();
  }

  // Ledger vs stock-on-hand reconciliation - Administrator and Inventory Manager
  @Get('reconciliation')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  getReconciliation() {
    return this.inventoryService.getReconciliation();
  }

  // Adjust stock / write off damage - Administrator and Inventory Manager
  @Post('adjustments')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  adjustStock(
    @Body() stockAdjustmentDto: StockAdjustmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.inventoryService.adjustStock(stockAdjustmentDto, user.id);
  }
}
