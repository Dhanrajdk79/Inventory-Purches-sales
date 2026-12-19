import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { StockAdjustmentDto } from './dto/stock-adjustment.dto/stock-adjustment.dto';
import { MovementQueryDto, LedgerQueryDto } from './dto/movement-query.dto';
import { recordStockMovement } from './stock-ledger';

const MOVEMENT_INCLUDE = {
  product: { select: { id: true, name: true, sku: true, unit: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.StockMovementInclude;

// Date filter for an optional from / to range (to = end of that day).
function dateRange(from?: string, to?: string) {
  if (!from && !to) return undefined;
  const range: Prisma.DateTimeFilter = {};
  if (from) range.gte = new Date(from);
  if (to) {
    const end = new Date(to);
    // A plain date ("2026-12-18") means "up to the end of that day".
    if (/^\d{4}-\d{2}-\d{2}$/.test(to)) end.setUTCHours(23, 59, 59, 999);
    range.lte = end;
  }
  return range;
}

const money = (value: number) => Math.round(value * 100) / 100;

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService) {}

  // Units reserved by pending sales and still expected from open purchases.
  private async reservedAndIncoming(productIds?: number[]) {
    const productFilter = productIds ? { productId: { in: productIds } } : {};

    const [reserved, ordered] = await Promise.all([
      this.prisma.saleItem.groupBy({
        by: ['productId'],
        where: { ...productFilter, sale: { status: 'PENDING' } },
        _sum: { quantity: true },
      }),
      this.prisma.purchaseItem.findMany({
        where: {
          ...productFilter,
          purchase: { status: { in: ['PENDING', 'PARTIALLY_RECEIVED'] } },
        },
        select: { productId: true, quantity: true, receivedQuantity: true },
      }),
    ]);

    const reservedById = new Map(
      reserved.map((r) => [r.productId, r._sum.quantity ?? 0]),
    );
    const incomingById = new Map<number, number>();
    for (const line of ordered) {
      incomingById.set(
        line.productId,
        (incomingById.get(line.productId) ?? 0) +
          (line.quantity - line.receivedQuantity),
      );
    }
    return { reservedById, incomingById };
  }

  // Current inventory of all active products:
  //   onHand    = physically in stock (product.quantity)
  //   reserved  = in pending sales, not yet dispatched
  //   available = onHand - reserved (what can still be sold)
  //   incoming  = ordered from suppliers, not yet received
  async getInventory() {
    const products = await this.prisma.product.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        sku: true,
        variant: true,
        unit: true,
        location: true,
        quantity: true,
        minStock: true,
        price: true,
        costPrice: true,
        category: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });

    const { reservedById, incomingById } = await this.reservedAndIncoming();

    return products.map((product) => {
      const reserved = reservedById.get(product.id) ?? 0;
      return {
        ...product,
        onHand: product.quantity,
        reserved,
        available: product.quantity - reserved,
        incoming: incomingById.get(product.id) ?? 0,
      };
    });
  }

  // Products at or below their reorder level
  async getLowStockProducts() {
    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        quantity: { lte: this.prisma.product.fields.minStock },
      },
      select: {
        id: true,
        name: true,
        sku: true,
        variant: true,
        unit: true,
        location: true,
        quantity: true,
        minStock: true,
        category: { select: { name: true } },
      },
      orderBy: { quantity: 'asc' },
    });

    const { incomingById } = await this.reservedAndIncoming(
      products.map((p) => p.id),
    );

    return products.map((product) => ({
      ...product,
      incoming: incomingById.get(product.id) ?? 0,
      // Enough to get back up to twice the reorder level, minus what is
      // already on order.
      suggestedReorder: Math.max(
        product.minStock * 2 -
          product.quantity -
          (incomingById.get(product.id) ?? 0),
        0,
      ),
    }));
  }

  // Stock movement history, newest first, with optional filters
  async getStockMovements(query: MovementQueryDto = {}) {
    return this.prisma.stockMovement.findMany({
      where: {
        productId: query.productId,
        type: query.type,
        createdAt: dateRange(query.from, query.to),
      },
      include: MOVEMENT_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit ?? 500,
    });
  }

  // Get one stock movement by ID
  async getStockMovementById(id: number) {
    const movement = await this.prisma.stockMovement.findUnique({
      where: { id },
      include: MOVEMENT_INCLUDE,
    });

    if (!movement) {
      throw new NotFoundException('Stock movement not found');
    }

    return movement;
  }

  // Ledger of one product for a period: opening balance, every movement
  // in order with its running balance, totals per type and closing
  // balance. closing must equal opening + sum(movements).
  async getProductLedger(query: LedgerQueryDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: query.productId },
      select: {
        id: true,
        name: true,
        sku: true,
        variant: true,
        unit: true,
        location: true,
        quantity: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const range = dateRange(query.from, query.to);

    // Opening balance = balance after the last movement before the period.
    const before = range?.gte
      ? await this.prisma.stockMovement.findFirst({
          where: { productId: product.id, createdAt: { lt: range.gte } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { balanceAfter: true },
        })
      : null;
    const openingBalance = before?.balanceAfter ?? 0;

    const movements = await this.prisma.stockMovement.findMany({
      where: { productId: product.id, createdAt: range },
      include: { createdBy: { select: { id: true, name: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    const totals: Record<string, number> = {};
    let netChange = 0;
    for (const movement of movements) {
      totals[movement.type] = (totals[movement.type] ?? 0) + movement.quantity;
      netChange += movement.quantity;
    }

    const closingBalance = openingBalance + netChange;
    const lastRecorded = movements.at(-1)?.balanceAfter ?? openingBalance;

    return {
      product,
      from: query.from ?? null,
      to: query.to ?? null,
      openingBalance,
      totals,
      netChange,
      closingBalance,
      // The running balance stored on the last movement agrees with the
      // arithmetic -- a cheap integrity check shown on the ledger page.
      balanced: closingBalance === lastRecorded,
      movements,
    };
  }

  // Stock valuation at cost and at selling price, per product and category
  async getValuation() {
    const products = await this.prisma.product.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        sku: true,
        variant: true,
        unit: true,
        quantity: true,
        costPrice: true,
        price: true,
        category: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });

    const rows = products.map((product) => {
      const costValue = product.quantity * Number(product.costPrice);
      const retailValue = product.quantity * Number(product.price);
      return {
        id: product.id,
        name: product.name,
        sku: product.sku,
        variant: product.variant,
        unit: product.unit,
        category: product.category,
        quantity: product.quantity,
        costPrice: Number(product.costPrice),
        price: Number(product.price),
        costValue: money(costValue),
        retailValue: money(retailValue),
        potentialMargin: money(retailValue - costValue),
      };
    });

    const byCategory = new Map<
      string,
      { category: string; quantity: number; costValue: number; retailValue: number }
    >();
    for (const row of rows) {
      const key = row.category.name;
      const entry = byCategory.get(key) ?? {
        category: key,
        quantity: 0,
        costValue: 0,
        retailValue: 0,
      };
      entry.quantity += row.quantity;
      entry.costValue = money(entry.costValue + row.costValue);
      entry.retailValue = money(entry.retailValue + row.retailValue);
      byCategory.set(key, entry);
    }

    const totalCost = money(rows.reduce((s, r) => s + r.costValue, 0));
    const totalRetail = money(rows.reduce((s, r) => s + r.retailValue, 0));

    return {
      generatedAt: new Date().toISOString(),
      method: 'Quantity on hand x current cost price',
      totals: {
        products: rows.length,
        units: rows.reduce((s, r) => s + r.quantity, 0),
        costValue: totalCost,
        retailValue: totalRetail,
        potentialMargin: money(totalRetail - totalCost),
      },
      byCategory: [...byCategory.values()].sort(
        (a, b) => b.costValue - a.costValue,
      ),
      products: rows,
    };
  }

  // Reconciliation: for every product, the stock on hand must equal the
  // sum of its ledger movements and the running balance of its latest
  // movement. Any difference means stock changed outside the ledger.
  async getReconciliation() {
    const rows = await this.prisma.$queryRaw<
      {
        id: number;
        name: string;
        sku: string;
        isActive: boolean;
        onHand: number;
        ledgerTotal: number;
        lastBalance: number | null;
        movementCount: number;
      }[]
    >`
      SELECT
        p."id",
        p."name",
        p."sku",
        p."isActive",
        p."quantity" AS "onHand",
        COALESCE(SUM(m."quantity"), 0)::int AS "ledgerTotal",
        (
          SELECT l."balanceAfter"
          FROM "StockMovement" l
          WHERE l."productId" = p."id"
          ORDER BY l."createdAt" DESC, l."id" DESC
          LIMIT 1
        ) AS "lastBalance",
        COUNT(m."id")::int AS "movementCount"
      FROM "Product" p
      LEFT JOIN "StockMovement" m ON m."productId" = p."id"
      GROUP BY p."id"
      ORDER BY p."name"
    `;

    const products = rows.map((row) => {
      const lastBalance = row.lastBalance ?? 0;
      return {
        ...row,
        lastBalance,
        difference: row.onHand - row.ledgerTotal,
        reconciled:
          row.onHand === row.ledgerTotal && row.onHand === lastBalance,
      };
    });

    const mismatched = products.filter((p) => !p.reconciled);

    return {
      checkedAt: new Date().toISOString(),
      productsChecked: products.length,
      mismatched: mismatched.length,
      reconciled: mismatched.length === 0,
      products,
    };
  }

  // Adjust stock safely and record the movement atomically
  async adjustStock(dto: StockAdjustmentDto, userId?: number) {
    const { productId, quantity, reason } = dto;
    const type = dto.type ?? 'ADJUSTMENT';

    // Reject zero adjustment
    if (quantity === 0) {
      throw new BadRequestException('Adjustment quantity cannot be zero');
    }

    if (type === 'DAMAGE' && quantity > 0) {
      throw new BadRequestException(
        'A damage write-off must reduce stock (use a negative quantity)',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const result = await recordStockMovement(tx, {
        productId,
        quantity,
        type,
        reference: `${type === 'DAMAGE' ? 'DMG' : 'ADJ'}-${Date.now()}`,
        notes: reason.trim(),
        userId,
        requireActive: true,
      }).catch((error: unknown) => {
        // Keep the original 400 for a short adjustment
        if (
          error instanceof Error &&
          error.message.startsWith('Insufficient stock')
        ) {
          throw new BadRequestException(
            `Insufficient stock for this adjustment. ${error.message}`,
          );
        }
        throw error;
      });

      const movement = await tx.stockMovement.findUniqueOrThrow({
        where: { id: result.movementId },
        include: MOVEMENT_INCLUDE,
      });

      return {
        message: 'Stock adjusted successfully',
        previousQuantity: result.balanceBefore,
        newQuantity: result.balanceAfter,
        movement,
      };
    });
  }
}
