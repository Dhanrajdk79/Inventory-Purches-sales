import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { recordStockMovement } from '../inventory/stock-ledger';
import { CreateSaleDto } from './dto/create-sale.dto';
import { CancelDto } from '../common/dto/cancel.dto';

// What every sale response includes.
const SALE_INCLUDE = {
  customer: true,
  createdBy: { select: { id: true, name: true } },
  completedBy: { select: { id: true, name: true } },
  cancelledBy: { select: { id: true, name: true } },
  items: {
    include: {
      product: {
        select: { id: true, name: true, sku: true, variant: true, unit: true },
      },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.SaleInclude;

@Injectable()
export class SalesService {
  constructor(private prisma: PrismaService) {}

  // Create a new (pending) sale. Stock is reserved, not yet deducted:
  // it leaves the shelf when the sale is completed.
  async create(createSaleDto: CreateSaleDto, userId?: number) {
    const { invoiceNumber, customerId, notes, items } = createSaleDto;

    const productIds = items.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
      throw new BadRequestException(
        'Each product can appear only once in a sale',
      );
    }

    // 1. Check duplicate invoice number
    const existingSale = await this.prisma.sale.findUnique({
      where: { invoiceNumber },
    });

    if (existingSale) {
      throw new ConflictException('Invoice number already exists');
    }

    // 2. Check whether customer exists and is active
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, isActive: true },
    });

    if (!customer) {
      throw new NotFoundException('Active customer not found');
    }

    const totalAmount = items.reduce(
      (sum, item) => sum + item.quantity * item.sellingPrice,
      0,
    );

    try {
      return await this.prisma.$transaction(async (tx) => {
        // 3. Lock the product rows (in id order, so two sales never wait
        //    on each other in a cycle) for the rest of the transaction.
        //    Another sale for the same products waits here until this one
        //    has been saved, so reservations can never add up to more
        //    than is on hand.
        const lockIds = [...productIds].sort((a, b) => a - b);
        await tx.$queryRaw`
          SELECT "id" FROM "Product"
          WHERE "id" IN (${Prisma.join(lockIds)})
          ORDER BY "id"
          FOR UPDATE
        `;

        // 4. Validate products and check available stock
        //    (on hand minus what other pending sales have reserved)
        const products = await tx.product.findMany({
          where: { id: { in: productIds }, isActive: true },
          select: { id: true, name: true, sku: true, quantity: true },
        });
        const productById = new Map(products.map((p) => [p.id, p]));

        const reserved = await tx.saleItem.groupBy({
          by: ['productId'],
          where: { productId: { in: productIds }, sale: { status: 'PENDING' } },
          _sum: { quantity: true },
        });
        const reservedById = new Map(
          reserved.map((r) => [r.productId, r._sum.quantity ?? 0]),
        );

        for (const item of items) {
          const product = productById.get(item.productId);
          if (!product) {
            throw new NotFoundException(
              `Active product with ID ${item.productId} not found`,
            );
          }

          const available =
            product.quantity - (reservedById.get(item.productId) ?? 0);
          if (item.quantity > available) {
            throw new ConflictException(
              `Only ${Math.max(available, 0)} unit(s) of ${product.name} (${product.sku}) are available`,
            );
          }
        }

        // 5. Create the sale with its items (this is the reservation)
        return tx.sale.create({
          data: {
            invoiceNumber: invoiceNumber.trim(),
            customerId,
            notes,
            totalAmount,
            createdById: userId ?? null,
            items: {
              create: items.map((item) => ({
                productId: item.productId,
                quantity: item.quantity,
                sellingPrice: item.sellingPrice,
                subtotal: item.quantity * item.sellingPrice,
              })),
            },
          },
          include: SALE_INCLUDE,
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Invoice number already exists');
      }
      throw error;
    }
  }

  // Get all sales
  async findAll() {
    return this.prisma.sale.findMany({
      include: SALE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  // Get sale by ID
  async findOne(id: number) {
    const sale = await this.prisma.sale.findUnique({
      where: { id },
      include: SALE_INCLUDE,
    });

    if (!sale) {
      throw new NotFoundException('Sale not found');
    }

    return sale;
  }

  // Complete (dispatch) a sale and deduct product stock
  async completeSale(id: number, userId?: number) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Find the sale and its items
      const sale = await tx.sale.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!sale) {
        throw new NotFoundException('Sale not found');
      }

      // 2. Only pending sales can be completed
      if (sale.status !== 'PENDING') {
        throw new ConflictException('Only pending sales can be completed');
      }

      // 3. Claim the sale so two simultaneous requests cannot both complete it
      const claimed = await tx.sale.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          completedById: userId ?? null,
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException('Sale has already been processed');
      }

      // 4. Deduct stock through the ledger. If any line is short, the
      //    whole transaction (status change included) is rolled back.
      for (const item of sale.items) {
        await recordStockMovement(tx, {
          productId: item.productId,
          quantity: -item.quantity,
          type: 'SALE',
          reference: sale.invoiceNumber,
          notes: 'Stock dispatched for completed sale',
          userId,
        });
      }

      // 5. Return updated sale details
      return tx.sale.findUniqueOrThrow({
        where: { id },
        include: SALE_INCLUDE,
      });
    });
  }

  // Cancel a pending sale (no stock has moved yet, so none is restored)
  async cancelSale(id: number, dto: CancelDto, userId?: number) {
    const sale = await this.prisma.sale.findUnique({ where: { id } });

    if (!sale) {
      throw new NotFoundException('Sale not found');
    }

    const claimed = await this.prisma.sale.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: dto.reason.trim(),
        cancelledById: userId ?? null,
      },
    });

    if (claimed.count !== 1) {
      throw new ConflictException(
        'Only pending sales can be cancelled. Use a sales return for a completed sale.',
      );
    }

    return this.findOne(id);
  }
}
