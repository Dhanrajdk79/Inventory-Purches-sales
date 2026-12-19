
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(private prisma: PrismaService) {}

  // CREATE CUSTOMER
  async create(createCustomerDto: CreateCustomerDto) {
    return this.prisma.customer.create({
      data: createCustomerDto,
    });
  }

  // GET ALL ACTIVE CUSTOMERS
  async findAll() {
    return this.prisma.customer.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  // GET CUSTOMER BY ID
  async findOne(id: number) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id,
        isActive: true,
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    return customer;
  }

  // UPDATE CUSTOMER
  async update(
    id: number,
    updateCustomerDto: UpdateCustomerDto,
  ) {
    await this.findOne(id);

    return this.prisma.customer.update({
      where: { id },
      data: updateCustomerDto,
    });
  }

  // SOFT DELETE CUSTOMER
  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.customer.update({
      where: { id },
      data: {
        isActive: false,
      },
    });
  }
}
