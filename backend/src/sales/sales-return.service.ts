
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSaleReturnDto } from './dto/create-sale-return.dto';
import { recordStockMovement } from '../inventory/stock-ledger';

// What every sales-return response includes.
const RETURN_INCLUDE = {
  createdBy: { select: { id: true, name: true } },
  sale: {
    include: {
      customer: true,
    },
  },
  items: {
    include: {
      product: { select: { id: true, name: true, sku: true, variant: true, unit: true } },
      saleItem: true,
    },
  },
} satisfies Prisma.SaleReturnInclude;

@Injectable()
export class SalesReturnService {
  constructor(private prisma: PrismaService) {}

  // ==========================================
  // CREATE SALES RETURN
  // ==========================================

  async create(createSaleReturnDto: CreateSaleReturnDto, userId?: number) {
    const { returnNumber, saleId, notes, items } = createSaleReturnDto;

    // Prevent duplicate sale item entries in one return
    const saleItemIds = items.map((item) => item.saleItemId);

    if (new Set(saleItemIds).size !== saleItemIds.length) {
      throw new BadRequestException(
        'The same sale item cannot appear more than once in a return',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // 1. Check whether return number already exists
          const existingReturn = await tx.saleReturn.findUnique({
            where: { returnNumber },
          });

          if (existingReturn) {
            throw new ConflictException(
              'Return number already exists',
            );
          }

          // 2. Find the original sale
          const sale = await tx.sale.findUnique({
            where: { id: saleId },
          });

          if (!sale) {
            throw new NotFoundException('Sale not found');
          }

          // 3. Only completed sales can be returned
          if (sale.status !== 'COMPLETED') {
            throw new ConflictException(
              'Only completed sales can be returned',
            );
          }

          let totalAmount = 0;

          const returnItems: {
            saleItemId: number;
            productId: number;
            quantity: number;
            sellingPrice: number;
            subtotal: number;
          }[] = [];

          // 4. Validate each returned item
          for (const item of items) {
            const saleItem = await tx.saleItem.findFirst({
              where: {
                id: item.saleItemId,
                saleId,
              },
              include: {
                product: true,
              },
            });

            if (!saleItem) {
              throw new NotFoundException(
                `Sale item ID ${item.saleItemId} does not belong to this sale`,
              );
            }

            // 5. Calculate quantity already returned
            const previousReturns = await tx.saleReturnItem.aggregate({
              where: {
                saleItemId: saleItem.id,
              },
              _sum: {
                quantity: true,
              },
            });

            const alreadyReturned =
              previousReturns._sum.quantity ?? 0;

            const remainingQuantity =
              saleItem.quantity - alreadyReturned;

            // 6. Prevent excessive returns
            if (item.quantity > remainingQuantity) {
              throw new ConflictException(
                `Only ${remainingQuantity} units can be returned for ${saleItem.product.name}`,
              );
            }

            if (remainingQuantity <= 0) {
              throw new ConflictException(
                `${saleItem.product.name} has already been fully returned`,
              );
            }

            const sellingPrice = Number(saleItem.sellingPrice);
            const subtotal = item.quantity * sellingPrice;

            totalAmount += subtotal;

            returnItems.push({
              saleItemId: saleItem.id,
              productId: saleItem.productId,
              quantity: item.quantity,
              sellingPrice,
              subtotal,
            });
          }

          // 7. Create return record and return items
          const saleReturn = await tx.saleReturn.create({
            data: {
              returnNumber,
              saleId,
              notes,
              totalAmount,
              createdById: userId ?? null,
              items: {
                create: returnItems.map((item) => ({
                  saleItemId: item.saleItemId,
                  productId: item.productId,
                  quantity: item.quantity,
                  sellingPrice: item.sellingPrice,
                  subtotal: item.subtotal,
                })),
              },
            },
          });

          // 8. Restore stock and record stock movements
          for (const item of returnItems) {
            await recordStockMovement(tx, {
              productId: item.productId,
              quantity: item.quantity,
              type: 'RETURN',
              reference: returnNumber,
              notes: `Stock restored from sales return ${returnNumber} (invoice ${sale.invoiceNumber})`,
              userId,
            });
          }

          // 9. Return complete details
          return tx.saleReturn.findUnique({
            where: {
              id: saleReturn.id,
            },
            include: RETURN_INCLUDE,
          });
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Return number already exists',
        );
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Another return was processed simultaneously. Please try again.',
        );
      }

      throw error;
    }
  }

  // ==========================================
  // GET ALL SALES RETURNS
  // ==========================================

  async findAll() {
    return this.prisma.saleReturn.findMany({
      include: RETURN_INCLUDE,
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  // ==========================================
  // GET SALES RETURN BY ID
  // ==========================================

  async findOne(id: number) {
    const saleReturn = await this.prisma.saleReturn.findUnique({
      where: { id },
      include: RETURN_INCLUDE,
    });

    if (!saleReturn) {
      throw new NotFoundException('Sales return not found');
    }

    return saleReturn;
  }
}
