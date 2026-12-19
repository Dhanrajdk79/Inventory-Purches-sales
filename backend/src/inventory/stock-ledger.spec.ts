import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { recordStockMovement } from './stock-ledger';

// A transaction client with only what recordStockMovement uses.
function createTx() {
  return {
    $queryRaw: jest.fn(),
    product: { findUnique: jest.fn() },
    stockMovement: { create: jest.fn().mockResolvedValue({ id: 99 }) },
  };
}

const asTx = (tx: ReturnType<typeof createTx>) =>
  tx as unknown as Prisma.TransactionClient;

describe('recordStockMovement (stock ledger)', () => {
  it('adds stock and records balance before / after and the user', async () => {
    const tx = createTx();
    tx.$queryRaw.mockResolvedValue([{ quantity: 15 }]);

    const result = await recordStockMovement(asTx(tx), {
      productId: 1,
      quantity: 5,
      type: 'PURCHASE',
      reference: 'PO-1',
      userId: 7,
    });

    expect(result).toEqual({
      movementId: 99,
      balanceBefore: 10,
      balanceAfter: 15,
    });
    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: 'PURCHASE',
        quantity: 5,
        balanceBefore: 10,
        balanceAfter: 15,
        reference: 'PO-1',
        productId: 1,
        createdById: 7,
      }),
      select: { id: true },
    });
  });

  it('removes stock with a negative quantity', async () => {
    const tx = createTx();
    tx.$queryRaw.mockResolvedValue([{ quantity: 0 }]);

    const result = await recordStockMovement(asTx(tx), {
      productId: 1,
      quantity: -4,
      type: 'SALE',
      reference: 'INV-1',
    });

    expect(result.balanceBefore).toBe(4);
    expect(result.balanceAfter).toBe(0);
  });

  it('refuses to take stock below zero and writes no ledger row', async () => {
    const tx = createTx();
    // The guarded UPDATE matched no row ...
    tx.$queryRaw.mockResolvedValue([]);
    // ... because only 2 are on hand
    tx.product.findUnique.mockResolvedValue({
      name: 'Pen',
      sku: 'PEN-1',
      quantity: 2,
      isActive: true,
    });

    await expect(
      recordStockMovement(asTx(tx), {
        productId: 1,
        quantity: -3,
        type: 'SALE',
        reference: 'INV-2',
      }),
    ).rejects.toThrow(
      new ConflictException(
        'Insufficient stock for Pen (PEN-1): 2 on hand, 3 needed',
      ),
    );
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('reports a missing product as not found', async () => {
    const tx = createTx();
    tx.$queryRaw.mockResolvedValue([]);
    tx.product.findUnique.mockResolvedValue(null);

    await expect(
      recordStockMovement(asTx(tx), {
        productId: 404,
        quantity: 1,
        type: 'ADJUSTMENT',
        reference: 'ADJ-1',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('treats an inactive product as not found when it must be active', async () => {
    const tx = createTx();
    tx.$queryRaw.mockResolvedValue([]);
    tx.product.findUnique.mockResolvedValue({
      name: 'Old',
      sku: 'OLD-1',
      quantity: 10,
      isActive: false,
    });

    await expect(
      recordStockMovement(asTx(tx), {
        productId: 5,
        quantity: -1,
        type: 'ADJUSTMENT',
        reference: 'ADJ-2',
        requireActive: true,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each([0, 1.5])('rejects a change of %p without touching stock', async (quantity) => {
    const tx = createTx();

    await expect(
      recordStockMovement(asTx(tx), {
        productId: 1,
        quantity,
        type: 'ADJUSTMENT',
        reference: 'ADJ-3',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});
