import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PurchaseStatus } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { recordStockMovement } from '../inventory/stock-ledger';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { ReceivePurchaseDto } from './dto/receive-purchase.dto';
import { CancelDto } from '../common/dto/cancel.dto';

// What every purchase response includes.
const PURCHASE_INCLUDE = {
  supplier: true,
  createdBy: { select: { id: true, name: true } },
  cancelledBy: { select: { id: true, name: true } },
  items: {
    include: {
      product: {
        select: { id: true, name: true, sku: true, variant: true, unit: true },
      },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.PurchaseInclude;

// Statuses that can still receive goods.
const OPEN_STATUSES: PurchaseStatus[] = ['PENDING', 'PARTIALLY_RECEIVED'];

@Injectable()
export class PurchasesService {
  constructor(private prisma: PrismaService) {}

  async create(createPurchaseDto: CreatePurchaseDto, userId?: number) {
    const { purchaseNumber, supplierId, notes, items, expectedDate } =
      createPurchaseDto;

    // The same product twice on one order is almost always a mistake and
    // makes partial receipts ambiguous.
    const productIds = items.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
      throw new BadRequestException(
        'Each product can appear only once in a purchase order',
      );
    }

    // 1. Check whether purchase number already exists
    const existingPurchase = await this.prisma.purchase.findUnique({
      where: { purchaseNumber },
    });

    if (existingPurchase) {
      throw new ConflictException('Purchase number already exists');
    }

    // 2. Check whether supplier exists and is active
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: supplierId, isActive: true },
    });

    if (!supplier) {
      throw new NotFoundException('Active supplier not found');
    }

    // 3. Validate products and calculate total
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, isActive: true },
      select: { id: true },
    });
    const activeIds = new Set(products.map((p) => p.id));
    const missing = productIds.find((id) => !activeIds.has(id));
    if (missing !== undefined) {
      throw new NotFoundException(`Active product not found: ${missing}`);
    }

    const totalAmount = items.reduce(
      (sum, item) => sum + item.quantity * item.purchasePrice,
      0,
    );

    // 4. Create purchase with its items
    try {
      return await this.prisma.purchase.create({
        data: {
          purchaseNumber: purchaseNumber.trim(),
          supplierId,
          notes,
          expectedDate: expectedDate ? new Date(expectedDate) : null,
          totalAmount,
          createdById: userId ?? null,
          items: {
            create: items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              purchasePrice: item.purchasePrice,
              subtotal: item.quantity * item.purchasePrice,
            })),
          },
        },
        include: PURCHASE_INCLUDE,
      });
    } catch (error) {
      // Two requests with the same number at the same time.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Purchase number already exists');
      }
      throw error;
    }
  }

  // Get all purchases
  async findAll() {
    return this.prisma.purchase.findMany({
      include: PURCHASE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  // Get purchase by ID
  async findOne(id: number) {
    const purchase = await this.prisma.purchase.findUnique({
      where: { id },
      include: PURCHASE_INCLUDE,
    });

    if (!purchase) {
      throw new NotFoundException('Purchase not found');
    }

    return purchase;
  }

  // Receive goods against a purchase order: all outstanding quantities,
  // or only the lines / quantities given (partial goods receipt).
  async receivePurchase(
    id: number,
    dto: ReceivePurchaseDto = {},
    userId?: number,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Lock the purchase row: concurrent receipts of the same order
      //    wait here and then see the quantities this one received.
      const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT "id" FROM "Purchase" WHERE "id" = ${id} FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Purchase not found');
      }

      const purchase = await tx.purchase.findUniqueOrThrow({
        where: { id },
        include: { items: true },
      });

      // 2. Only open purchases can receive goods
      if (!OPEN_STATUSES.includes(purchase.status)) {
        throw new ConflictException(
          `A ${purchase.status.toLowerCase().replace('_', ' ')} purchase cannot receive goods`,
        );
      }

      // 3. Work out what to receive on each line
      const outstanding = new Map(
        purchase.items.map((item) => [
          item.id,
          item.quantity - item.receivedQuantity,
        ]),
      );

      let lines: { purchaseItemId: number; quantity: number }[];

      if (dto.items && dto.items.length > 0) {
        const ids = dto.items.map((line) => line.purchaseItemId);
        if (new Set(ids).size !== ids.length) {
          throw new BadRequestException(
            'Each purchase line can appear only once in a receipt',
          );
        }

        for (const line of dto.items) {
          const left = outstanding.get(line.purchaseItemId);
          if (left === undefined) {
            throw new NotFoundException(
              `Purchase line ${line.purchaseItemId} does not belong to this purchase`,
            );
          }
          if (line.quantity > left) {
            throw new ConflictException(
              `Only ${left} unit(s) are still outstanding on line ${line.purchaseItemId}`,
            );
          }
        }
        lines = dto.items;
      } else {
        lines = [...outstanding.entries()]
          .filter(([, left]) => left > 0)
          .map(([purchaseItemId, quantity]) => ({ purchaseItemId, quantity }));
      }

      if (lines.length === 0) {
        throw new ConflictException('Nothing is outstanding on this purchase');
      }

      // 4. Receive each line: update the line, then the stock ledger
      const notes = dto.notes?.trim();
      for (const line of lines) {
        const item = purchase.items.find((i) => i.id === line.purchaseItemId)!;

        await tx.purchaseItem.update({
          where: { id: item.id },
          data: { receivedQuantity: { increment: line.quantity } },
        });

        await recordStockMovement(tx, {
          productId: item.productId,
          quantity: line.quantity,
          type: 'PURCHASE',
          reference: purchase.purchaseNumber,
          notes: notes
            ? `Goods received: ${notes}`
            : 'Goods received against purchase order',
          userId,
        });

        outstanding.set(item.id, outstanding.get(item.id)! - line.quantity);
      }

      // 5. Fully received, or still partly outstanding?
      const fullyReceived = [...outstanding.values()].every((left) => left === 0);

      return tx.purchase.update({
        where: { id },
        data: {
          status: fullyReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED',
          receivedAt: new Date(),
        },
        include: PURCHASE_INCLUDE,
      });
    });
  }

  // Cancel a purchase. A pending order is cancelled outright; a partly
  // received one is closed: what arrived stays in stock, the rest is no
  // longer expected.
  async cancelPurchase(id: number, dto: CancelDto, userId?: number) {
    return this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({ where: { id } });

      if (!purchase) {
        throw new NotFoundException('Purchase not found');
      }

      // Only claim it if it is still open: a concurrent receipt or cancel
      // that got there first makes this update match no rows.
      const claimed = await tx.purchase.updateMany({
        where: { id, status: { in: OPEN_STATUSES } },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: dto.reason.trim(),
          cancelledById: userId ?? null,
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(
          'Only pending or partially received purchases can be cancelled',
        );
      }

      return tx.purchase.findUniqueOrThrow({
        where: { id },
        include: PURCHASE_INCLUDE,
      });
    });
  }
}
