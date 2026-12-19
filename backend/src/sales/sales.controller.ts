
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

import { SalesService } from './sales.service';
import { SalesReturnService } from './sales-return.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { CreateSaleReturnDto } from './dto/create-sale-return.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PasswordChangeGuard } from '../auth/guards/password-change.guard';
import { CancelDto } from '../common/dto/cancel.dto';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator';

@Controller('sales')
@UseGuards(JwtAuthGuard, PasswordChangeGuard, RolesGuard)
export class SalesController {
  constructor(
    private salesService: SalesService,
    private salesReturnService: SalesReturnService,
  ) {}

  // ==========================================
  // SALES
  // ==========================================

  // Get all sales - all authenticated roles
  @Get()
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER, UserRole.SALES_STAFF)
  findAll() {
    return this.salesService.findAll();
  }

  // Create a sale - Admin and Sales Staff
  @Post()
  @Roles(UserRole.ADMIN, UserRole.SALES_STAFF)
  create(
    @Body() createSaleDto: CreateSaleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.create(createSaleDto, user.id);
  }

  // Complete a pending sale - Admin and Sales Staff
  @Patch(':id/complete')
  @Roles(UserRole.ADMIN, UserRole.SALES_STAFF)
  completeSale(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.completeSale(id, user.id);
  }

  // Cancel a pending sale - Admin and Sales Staff
  @Patch(':id/cancel')
  @Roles(UserRole.ADMIN, UserRole.SALES_STAFF)
  cancelSale(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.cancelSale(id, dto, user.id);
  }

  // ==========================================
  // SALES RETURNS
  // ==========================================

  // Create a sales return - Admin and Sales Staff
  @Post('returns')
  @Roles(UserRole.ADMIN, UserRole.SALES_STAFF)
  createReturn(
    @Body() dto: CreateSaleReturnDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesReturnService.create(dto, user.id);
  }

  // Get all sales returns - all authenticated roles
  @Get('returns')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER, UserRole.SALES_STAFF)
  findAllReturns() {
    return this.salesReturnService.findAll();
  }

  // Get sales return by ID - all authenticated roles
  @Get('returns/:id')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER, UserRole.SALES_STAFF)
  findOneReturn(@Param('id', ParseIntPipe) id: number) {
    return this.salesReturnService.findOne(id);
  }

  // ==========================================
  // GET SALE BY ID
  // ==========================================

  // View sale details - all authenticated roles
  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER, UserRole.SALES_STAFF)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.salesService.findOne(id);
  }
}
