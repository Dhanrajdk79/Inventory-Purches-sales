import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { InventoryService } from './inventory.service';
import { PrismaService } from '../prisma/prisma.service';

describe('InventoryService', () => {
  let service: InventoryService;
  let stock: Record<number, number>;

  const tx = {
    $queryRaw: jest.fn(),
    product: { findUnique: jest.fn() },
    stockMovement: {
      create: jest.fn().mockResolvedValue({ id: 50 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 50 }),
    },
  };

  const prismaMock = {
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    product: { findMany: jest.fn(), findUnique: jest.fn() },
    stockMovement: { findFirst: jest.fn(), findMany: jest.fn() },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    stock = { 1: 10 };
    tx.$queryRaw.mockImplementation(
      (_s: TemplateStringsArray, ...values: unknown[]) => {
        const [change, productId] = values as [number, number];
        if (stock[productId] === undefined || stock[productId] + change < 0) {
          return Promise.resolve([]);
        }
        stock[productId] += change;
        return Promise.resolve([{ quantity: stock[productId] }]);
      },
    );
    tx.product.findUnique.mockImplementation(({ where }) =>
      Promise.resolve(
        stock[where.id] === undefined
          ? null
          : { name: 'Cable', sku: 'CB-1', quantity: stock[where.id], isActive: true },
      ),
    );
    tx.stockMovement.create.mockResolvedValue({ id: 50 });
    tx.stockMovement.findUniqueOrThrow.mockResolvedValue({ id: 50 });
    prismaMock.$transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    service = new InventoryService(prismaMock as unknown as PrismaService);
  });

  describe('adjustStock', () => {
    it('corrects stock upwards after a count and records the user', async () => {
      const result = await service.adjustStock(
        { productId: 1, quantity: 4, reason: 'Stock count' },
        9,
      );

      expect(result).toMatchObject({ previousQuantity: 10, newQuantity: 14 });
      expect(tx.stockMovement.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'ADJUSTMENT',
            quantity: 4,
            notes: 'Stock count',
            createdById: 9,
          }),
        }),
      );
    });

    it('writes off damaged stock with its own movement type', async () => {
      await service.adjustStock({
        productId: 1,
        quantity: -2,
        reason: 'Broken in transit',
        type: 'DAMAGE',
      });

      expect(stock[1]).toBe(8);
      expect(tx.stockMovement.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ type: 'DAMAGE', quantity: -2 }),
        }),
      );
    });

    it('rejects a damage write-off that would add stock', async () => {
      await expect(
        service.adjustStock({
          productId: 1,
          quantity: 2,
          reason: 'x',
          type: 'DAMAGE',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a zero adjustment', async () => {
      await expect(
        service.adjustStock({ productId: 1, quantity: 0, reason: 'x' }),
      ).rejects.toThrow('Adjustment quantity cannot be zero');
    });

    it('rejects an adjustment that would make stock negative', async () => {
      await expect(
        service.adjustStock({ productId: 1, quantity: -11, reason: 'Count' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(stock[1]).toBe(10);
      expect(tx.stockMovement.create).not.toHaveBeenCalled();
    });

    it('rejects an unknown product', async () => {
      await expect(
        service.adjustStock({ productId: 2, quantity: 1, reason: 'Count' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getValuation', () => {
    it('values stock at cost and selling price, per category and in total', async () => {
      prismaMock.product.findMany.mockResolvedValue([
        {
          id: 1,
          name: 'Keyboard',
          sku: 'KB',
          variant: null,
          unit: 'pcs',
          quantity: 3,
          costPrice: new Prisma.Decimal('10.50'),
          price: new Prisma.Decimal('20'),
          category: { id: 1, name: 'Electronics' },
        },
        {
          id: 2,
          name: 'Rice',
          sku: 'RC',
          variant: null,
          unit: 'kg',
          quantity: 10,
          costPrice: new Prisma.Decimal('1.25'),
          price: new Prisma.Decimal('2'),
          category: { id: 2, name: 'Grocery' },
        },
      ]);

      const report = await service.getValuation();

      expect(report.totals).toEqual({
        products: 2,
        units: 13,
        costValue: 44,
        retailValue: 80,
        potentialMargin: 36,
      });
      expect(report.byCategory[0]).toEqual({
        category: 'Electronics',
        quantity: 3,
        costValue: 31.5,
        retailValue: 60,
      });
    });
  });

  describe('getProductLedger', () => {
    it('gives opening balance, movements and a matching closing balance', async () => {
      prismaMock.product.findUnique.mockResolvedValue({ id: 1, quantity: 12 });
      prismaMock.stockMovement.findFirst.mockResolvedValue({ balanceAfter: 5 });
      prismaMock.stockMovement.findMany.mockResolvedValue([
        { type: 'PURCHASE', quantity: 10, balanceAfter: 15 },
        { type: 'SALE', quantity: -4, balanceAfter: 11 },
        { type: 'RETURN', quantity: 1, balanceAfter: 12 },
      ]);

      const ledger = await service.getProductLedger({
        productId: 1,
        from: '2026-12-01',
        to: '2026-12-31',
      });

      expect(ledger).toMatchObject({
        openingBalance: 5,
        netChange: 7,
        closingBalance: 12,
        balanced: true,
        totals: { PURCHASE: 10, SALE: -4, RETURN: 1 },
      });
    });

    it('flags a ledger whose stored balances do not add up', async () => {
      prismaMock.product.findUnique.mockResolvedValue({ id: 1, quantity: 12 });
      prismaMock.stockMovement.findMany.mockResolvedValue([
        { type: 'PURCHASE', quantity: 10, balanceAfter: 9 },
      ]);

      const ledger = await service.getProductLedger({ productId: 1 });
      expect(ledger.balanced).toBe(false);
    });

    it('rejects an unknown product', async () => {
      prismaMock.product.findUnique.mockResolvedValue(null);
      await expect(
        service.getProductLedger({ productId: 404 }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getReconciliation', () => {
    it('reports products whose stock does not match the ledger', async () => {
      prismaMock.$queryRaw.mockResolvedValue([
        { id: 1, name: 'A', sku: 'A', isActive: true, onHand: 5, ledgerTotal: 5, lastBalance: 5, movementCount: 2 },
        { id: 2, name: 'B', sku: 'B', isActive: true, onHand: 7, ledgerTotal: 4, lastBalance: 4, movementCount: 1 },
        { id: 3, name: 'C', sku: 'C', isActive: true, onHand: 0, ledgerTotal: 0, lastBalance: null, movementCount: 0 },
      ]);

      const result = await service.getReconciliation();

      expect(result).toMatchObject({
        productsChecked: 3,
        mismatched: 1,
        reconciled: false,
      });
      expect(result.products[1]).toMatchObject({ difference: 3, reconciled: false });
      expect(result.products[2]).toMatchObject({ lastBalance: 0, reconciled: true });
    });
  });
});
