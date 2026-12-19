
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

@Injectable()
export class SuppliersService {
  constructor(private prisma: PrismaService) {}

  // CREATE SUPPLIER
  async create(createSupplierDto: CreateSupplierDto) {
    return this.prisma.supplier.create({
      data: createSupplierDto,
    });
  }

  // GET ALL ACTIVE SUPPLIERS
  async findAll() {
    return this.prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  // GET SUPPLIER BY ID
  async findOne(id: number) {
    const supplier = await this.prisma.supplier.findFirst({
      where: {
        id,
        isActive: true,
      },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    return supplier;
  }

  // UPDATE SUPPLIER
  async update(
    id: number,
    updateSupplierDto: UpdateSupplierDto,
  ) {
    await this.findOne(id);

    return this.prisma.supplier.update({
      where: { id },
      data: updateSupplierDto,
    });
  }

  // SOFT DELETE SUPPLIER
  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.supplier.update({
      where: { id },
      data: {
        isActive: false,
      },
    });
  }
}
