
import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

import * as bcrypt from 'bcryptjs';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  // Create a new user
  async create(createUserDto: CreateUserDto) {
    const email = createUserDto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    const hashedPassword = await bcrypt.hash(
      createUserDto.password,
      12,
    );

    const user = await this.prisma.user.create({
      data: {
        name: createUserDto.name.trim(),
        email,
        password: hashedPassword,
        role: createUserDto.role,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    return {
      message: 'User created successfully',
      user,
    };
  }

  // Get all users
  async findAll() {
    const users = await this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return {
      message: 'Users retrieved successfully',
      total: users.length,
      users,
    };
  }

  // Get one user by ID
  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return {
      message: 'User retrieved successfully',
      user,
    };
  }

  // Update user details
  async update(id: number, updateUserDto: UpdateUserDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    const updateData: {
      name?: string;
      email?: string;
      role?: UpdateUserDto['role'];
    } = {};

    if (updateUserDto.name !== undefined) {
      const name = updateUserDto.name.trim();

      if (!name) {
        throw new BadRequestException('Name cannot be empty');
      }

      updateData.name = name;
    }

    if (updateUserDto.email !== undefined) {
      const email = updateUserDto.email.trim().toLowerCase();

      const emailUser = await this.prisma.user.findUnique({
        where: { email },
      });

      if (emailUser && emailUser.id !== id) {
        throw new ConflictException('Email is already registered');
      }

      updateData.email = email;
    }

    if (updateUserDto.role !== undefined) {
      updateData.role = updateUserDto.role;
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      message: 'User updated successfully',
      user,
    };
  }

  // Activate or deactivate a user
  async updateStatus(
    id: number,
    updateUserStatusDto: UpdateUserStatusDto,
  ) {
    const existingUser = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    if (existingUser.isActive === updateUserStatusDto.isActive) {
      throw new BadRequestException(
        `User account is already ${
          updateUserStatusDto.isActive ? 'active' : 'inactive'
        }`,
      );
    }

    if (
      existingUser.role === 'ADMIN' &&
      updateUserStatusDto.isActive === false
    ) {
      const activeAdminCount = await this.prisma.user.count({
        where: {
          role: 'ADMIN',
          isActive: true,
        },
      });

      if (activeAdminCount <= 1) {
        throw new BadRequestException(
          'Cannot deactivate the last active administrator',
        );
      }
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: {
        isActive: updateUserStatusDto.isActive,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      message: `User ${
        updateUserStatusDto.isActive ? 'activated' : 'deactivated'
      } successfully`,
      user,
    };
  }

  // Reset a user's password (Admin only).
  // The user must change this temporary password after login.
  async resetPassword(
    id: number,
    resetPasswordDto: ResetPasswordDto,
  ) {
    const existingUser = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    const hashedPassword = await bcrypt.hash(
      resetPasswordDto.newPassword,
      12,
    );

    await this.prisma.user.update({
      where: { id },
      data: {
        password: hashedPassword,
        mustChangePassword: true,
        passwordChangedAt: null,
      },
    });

    return {
      message: 'Temporary password set successfully. User must change it after login.',
      userId: id,
    };
  }

  // Get pending password-reset requests (Admin only).
  async getPasswordResetRequests() {
    const requests = await this.prisma.passwordResetRequest.findMany({
      where: {
        status: 'PENDING',
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
          },
        },
      },
      orderBy: {
        requestedAt: 'asc',
      },
    });

    return {
      message: 'Pending password-reset requests retrieved successfully',
      total: requests.length,
      requests,
    };
  }

  // Approve a pending request and set a temporary password (Admin only).
  async approvePasswordReset(
    requestId: number,
    resetPasswordDto: ResetPasswordDto,
    adminId: number,
  ) {
    const request = await this.prisma.passwordResetRequest.findUnique({
      where: { id: requestId },
      include: {
        user: true,
      },
    });

    if (!request) {
      throw new NotFoundException('Password-reset request not found');
    }

    if (request.status !== 'PENDING') {
      throw new BadRequestException(
        'This password-reset request has already been resolved',
      );
    }

    if (!request.user.isActive) {
      throw new BadRequestException(
        'Cannot reset the password of an inactive user',
      );
    }

    const hashedPassword = await bcrypt.hash(
      resetPasswordDto.newPassword,
      12,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: request.userId },
        data: {
          password: hashedPassword,
          mustChangePassword: true,
          passwordChangedAt: null,
        },
      });

      await tx.passwordResetRequest.update({
        where: { id: requestId },
        data: {
          status: 'APPROVED',
          resolvedAt: new Date(),
          resolvedBy: adminId,
        },
      });
    });

    return {
      message: 'Password-reset request approved. Temporary password has been set.',
      requestId,
      userId: request.userId,
    };
  }

  // Reject a pending password-reset request (Admin only).
  async rejectPasswordReset(
    requestId: number,
    adminId: number,
  ) {
    const request = await this.prisma.passwordResetRequest.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      throw new NotFoundException('Password-reset request not found');
    }

    if (request.status !== 'PENDING') {
      throw new BadRequestException(
        'This password-reset request has already been resolved',
      );
    }

    await this.prisma.passwordResetRequest.update({
      where: { id: requestId },
      data: {
        status: 'REJECTED',
        resolvedAt: new Date(),
        resolvedBy: adminId,
      },
    });

    return {
      message: 'Password-reset request rejected successfully',
      requestId,
    };
  }
}
