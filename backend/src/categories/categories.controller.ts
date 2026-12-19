
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { UserRole } from '@prisma/client';

import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PasswordChangeGuard } from '../auth/guards/password-change.guard';

@Controller('categories')
@UseGuards(JwtAuthGuard, PasswordChangeGuard, RolesGuard)
export class CategoriesController {
  constructor(private categoriesService: CategoriesService) {}

  // View categories - all authenticated roles
  @Get()
  findAll() {
    return this.categoriesService.findAll();
  }

  // View one category - all authenticated roles
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.categoriesService.findOne(id);
  }

  // Create category - Admin and Inventory Manager
  @Post()
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  create(@Body() createCategoryDto: CreateCategoryDto) {
    return this.categoriesService.create(
      createCategoryDto.name,
      createCategoryDto.description,
    );
  }

  // Update category - Admin and Inventory Manager
  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCategoryDto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(
      id,
      updateCategoryDto.name,
      updateCategoryDto.description,
    );
  }

  // Deactivate category - Admin and Inventory Manager
  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.categoriesService.remove(id);
  }
}
