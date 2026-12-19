import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';

// ============================================================
// The single place where product stock changes.
//
// Every stock change (opening stock, goods receipt, sale, return,
// adjustment) goes through recordStockMovement() inside the caller's
// transaction, so that:
//   * the product row is updated with one atomic UPDATE ... RETURNING,
//     which locks the row until the transaction ends -- two concurrent
//     transactions on the same product are serialised by PostgreSQL;
//   * stock can never go negative (WHERE "quantity" + change >= 0, and a
//     CHECK constraint on the table as a second line of defence);
//   * the matching ledger row is written with the balance before and
//     after, and the user responsible.
// ============================================================

export interface StockMovementInput {
  productId: number;
  // Signed change: positive = stock in, negative = stock out.
  quantity: number;
  type: StockMovementType;
  reference: string;
  notes?: string;
  userId?: number | null;
  // Only adjustments require the product to still be active; a sale or
  // purchase created before a product was deactivated can still finish.
  requireActive?: boolean;
  // When it happened; defaults to now (seed data uses past dates).
  occurredAt?: Date;
}

export interface StockMovementResult {
  movementId: number;
  balanceBefore: number;
  balanceAfter: number;
}

export async function recordStockMovement(
  tx: Prisma.TransactionClient,
  input: StockMovementInput,
): Promise<StockMovementResult> {
  const {
    productId,
    quantity,
    type,
    reference,
    notes,
    userId,
    requireActive = false,
    occurredAt,
  } = input;

  if (!Number.isInteger(quantity) || quantity === 0) {
    throw new ConflictException('Stock change must be a non-zero whole number');
  }

  const rows = await tx.$queryRaw<{ quantity: number }[]>`
    UPDATE "Product"
    SET "quantity" = "quantity" + ${quantity},
        "updatedAt" = NOW()
    WHERE "id" = ${productId}
      AND "quantity" + ${quantity} >= 0
      AND (${!requireActive} OR "isActive" = true)
    RETURNING "quantity"
  `;

  if (rows.length === 0) {
    // Work out why nothing was updated, for a clear error message.
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { name: true, sku: true, quantity: true, isActive: true },
    });

    if (!product || (requireActive && !product.isActive)) {
      throw new NotFoundException(`Active product ${productId} not found`);
    }

    throw new ConflictException(
      `Insufficient stock for ${product.name} (${product.sku}): ` +
        `${product.quantity} on hand, ${-quantity} needed`,
    );
  }

  const balanceAfter = rows[0].quantity;
  const balanceBefore = balanceAfter - quantity;

  const movement = await tx.stockMovement.create({
    data: {
      type,
      quantity,
      balanceBefore,
      balanceAfter,
      reference,
      notes,
      productId,
      createdById: userId ?? null,
      ...(occurredAt && { createdAt: occurredAt }),
    },
    select: { id: true },
  });

  return { movementId: movement.id, balanceBefore, balanceAfter };
}
