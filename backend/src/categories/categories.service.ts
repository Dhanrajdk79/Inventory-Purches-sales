
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CategoriesService {
  constructor(private prisma: PrismaService) {}

  // Get all categories

async findAll() {
  return this.prisma.category.findMany({
    where: {
      isActive: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
}


  // Get one category
  async findOne(id: number) {
    const category = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return category;
  }

  // Create category
  async create(name: string, description?: string) {
    const existingCategory = await this.prisma.category.findUnique({
      where: { name },
    });

    if (existingCategory) {
      throw new ConflictException('Category already exists');
    }

    return this.prisma.category.create({
      data: {
        name,
        description,
      },
    });
  }

  // Update category
  async update(id: number, name?: string, description?: string) {
    await this.findOne(id);

    if (name) {
      const existingCategory = await this.prisma.category.findUnique({
        where: { name },
      });

      if (existingCategory && existingCategory.id !== id) {
        throw new ConflictException('Category name already exists');
      }
    }

    return this.prisma.category.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
      },
    });
  }
        // find 
        
  // Delete category
  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.category.update({
      where: { id },
      data: {
        isActive: false,
      },
    });
  }
}
