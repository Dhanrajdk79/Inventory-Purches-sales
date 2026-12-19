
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

import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { PasswordChangeGuard } from '../auth/guards/password-change.guard';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator';

@Controller('products')
@UseGuards(JwtAuthGuard, PasswordChangeGuard, RolesGuard)
export class ProductsController {
  constructor(private productsService: ProductsService) {}

  // View all products - all authenticated roles
  @Get()
  findAll() {
    return this.productsService.findAll();
  }

  // View one product - all authenticated roles
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.productsService.findOne(id);
  }

  // Create product - Admin and Inventory Manager
  @Post()
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  create(
    @Body() createProductDto: CreateProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.create(createProductDto, user.id);
  }

  // Update product - Admin and Inventory Manager
  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateProductDto: UpdateProductDto,
  ) {
    return this.productsService.update(id, updateProductDto);
  }

  // Deactivate product - Admin and Inventory Manager
  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.productsService.remove(id);
  }
}
