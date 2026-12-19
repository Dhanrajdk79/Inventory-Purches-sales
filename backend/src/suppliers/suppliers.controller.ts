
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { UserRole } from '@prisma/client';

import { SuppliersService } from './suppliers.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PasswordChangeGuard } from '../auth/guards/password-change.guard';

@Controller('suppliers')
@UseGuards(JwtAuthGuard, PasswordChangeGuard, RolesGuard)
export class SuppliersController {
  constructor(private suppliersService: SuppliersService) {}

  // View suppliers - all authenticated roles
  @Get()
  findAll() {
    return this.suppliersService.findAll();
  }

  // View one supplier - all authenticated roles
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.suppliersService.findOne(id);
  }

  // Create supplier - Admin and Inventory Manager
  @Post()
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  create(@Body() createSupplierDto: CreateSupplierDto) {
    return this.suppliersService.create(createSupplierDto);
  }

  // Update supplier - Admin and Inventory Manager
  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateSupplierDto: UpdateSupplierDto,
  ) {
    return this.suppliersService.update(id, updateSupplierDto);
  }

  // Deactivate supplier - Admin and Inventory Manager
  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.suppliersService.remove(id);
  }
}
