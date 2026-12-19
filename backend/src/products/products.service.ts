
import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { recordStockMovement } from '../inventory/stock-ledger';

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  // Create product and record opening stock
  async create(createProductDto: CreateProductDto, userId?: number) {
    const {
      name,
      sku,
      description,
      price,
      costPrice,
      quantity,
      minStock,
      categoryId,
      unit,
      location,
      variant,
    } = createProductDto;

    // Check whether SKU already exists
    const existingProduct = await this.prisma.product.findUnique({
      where: { sku },
    });

    if (existingProduct) {
      throw new ConflictException('Product SKU already exists');
    }

    // Check whether category exists and is active
    const category = await this.prisma.category.findFirst({
      where: {
        id: categoryId,
        isActive: true,
      },
    });

    if (!category) {
      throw new NotFoundException('Active category not found');
    }

    // Determine opening quantity
    const openingQuantity = quantity ?? 0;

    // Create product and opening stock movement atomically
    return this.prisma.$transaction(async (tx) => {
      // Step 1: Create product with zero stock
      const product = await tx.product.create({
        data: {
          name,
          sku,
          description,
          price,
          costPrice,
          quantity: 0,
          minStock: minStock ?? 5,
          unit: unit?.trim().toLowerCase() || 'pcs',
          location: location?.trim() || null,
          variant: variant?.trim() || null,
          categoryId,
        },
      });

      // Step 2: Opening stock goes through the ledger like any other change
      if (openingQuantity > 0) {
        await recordStockMovement(tx, {
          productId: product.id,
          quantity: openingQuantity,
          type: 'OPENING',
          reference: `OPENING-${product.sku}`,
          notes: 'Opening stock recorded when product was created',
          userId,
        });
      }

      // Step 3: Return created product with its real stock
      return tx.product.findUniqueOrThrow({
        where: { id: product.id },
        include: { category: true },
      });
    });
  }

  // Get all active products
  async findAll() {
    return this.prisma.product.findMany({
      where: {
        isActive: true,
      },
      include: {
        category: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  // Get one active product
  async findOne(id: number) {
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        isActive: true,
      },
      include: {
        category: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  // Update product details (quantity cannot be updated here)
  async update(id: number, updateProductDto: UpdateProductDto) {
    await this.findOne(id);

    const { sku, categoryId, unit, location, variant, ...otherData } =
      updateProductDto;

    // Check SKU uniqueness
    if (sku) {
      const existingProduct = await this.prisma.product.findUnique({
        where: { sku },
      });

      if (existingProduct && existingProduct.id !== id) {
        throw new ConflictException('Product SKU already exists');
      }
    }

    // Check category validity
    if (categoryId !== undefined) {
      const category = await this.prisma.category.findFirst({
        where: {
          id: categoryId,
          isActive: true,
        },
      });

      if (!category) {
        throw new NotFoundException('Active category not found');
      }
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        ...otherData,
        ...(sku !== undefined && { sku }),
        ...(categoryId !== undefined && { categoryId }),
        ...(unit !== undefined && {
          unit: unit.trim().toLowerCase() || 'pcs',
        }),
        ...(location !== undefined && { location: location.trim() || null }),
        ...(variant !== undefined && { variant: variant.trim() || null }),
      },
      include: {
        category: true,
      },
    });
  }

  // Soft delete product
  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.product.update({
      where: { id },
      data: {
        isActive: false,
      },
    });
  }
}
