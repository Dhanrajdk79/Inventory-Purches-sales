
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

import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PasswordChangeGuard } from '../auth/guards/password-change.guard';

@Controller('customers')
@UseGuards(JwtAuthGuard, PasswordChangeGuard, RolesGuard)export class CustomersController {
  constructor(private customersService: CustomersService) {}

  // View customers - all authenticated roles
  @Get()
  findAll() {
    return this.customersService.findAll();
  }

  // View one customer - all authenticated roles
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.customersService.findOne(id);
  }

  // Create customer - Admin and Sales Staff
  @Post()
  @Roles(UserRole.ADMIN, UserRole.SALES_STAFF)
  create(@Body() createCustomerDto: CreateCustomerDto) {
    return this.customersService.create(createCustomerDto);
  }

  // Update customer - Admin and Sales Staff
  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.SALES_STAFF)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCustomerDto: UpdateCustomerDto,
  ) {
    return this.customersService.update(id, updateCustomerDto);
  }

  // Deactivate customer - Admin and Sales Staff
  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.SALES_STAFF)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.customersService.remove(id);
  }
}
