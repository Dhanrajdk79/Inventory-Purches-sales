
import {
  Body,
  Controller,
  Post,
  Get,
  Patch,
  UseGuards,
  Param,
  ParseIntPipe,
} from '@nestjs/common';

import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';
import { PasswordChangeGuard } from '../auth/guards/password-change.guard';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/decorators/current-user.decorator';

@Controller('users')
@UseGuards(JwtAuthGuard, PasswordChangeGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Create a user (Admin only)
  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  // Get all users (Admin only)
  @Get()
  @Roles(UserRole.ADMIN)
  findAll() {
    return this.usersService.findAll();
  }

  // Get pending password-reset requests (Admin only)
  @Get('password-reset-requests')
  @Roles(UserRole.ADMIN)
  getPasswordResetRequests() {
    return this.usersService.getPasswordResetRequests();
  }

  // Approve a password-reset request (Admin only)
  @Patch('password-reset-requests/:id/approve')
  @Roles(UserRole.ADMIN)
  approvePasswordReset(
    @Param('id', ParseIntPipe) id: number,
    @Body() resetPasswordDto: ResetPasswordDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.approvePasswordReset(
      id,
      resetPasswordDto,
      user.id,
    );
  }

  // Reject a password-reset request (Admin only)
  @Patch('password-reset-requests/:id/reject')
  @Roles(UserRole.ADMIN)
  rejectPasswordReset(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.rejectPasswordReset(
      id,
      user.id,
    );
  }

  // Get one user by ID (Admin only)
  @Get(':id')
  @Roles(UserRole.ADMIN)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.findOne(id);
  }

  // Update user details (Admin only)
  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.usersService.update(id, updateUserDto);
  }

  // Activate or deactivate a user (Admin only)
  @Patch(':id/status')
  @Roles(UserRole.ADMIN)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserStatusDto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateStatus(id, updateUserStatusDto);
  }

  // Reset a user's password (Admin only)
  @Patch(':id/reset-password')
  @Roles(UserRole.ADMIN)
  resetPassword(
    @Param('id', ParseIntPipe) id: number,
    @Body() resetPasswordDto: ResetPasswordDto,
  ) {
    return this.usersService.resetPassword(id, resetPasswordDto);
  }
}
