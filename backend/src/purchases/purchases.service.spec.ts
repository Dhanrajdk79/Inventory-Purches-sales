import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PurchasesService } from './purchases.service';
import { PrismaService } from '../prisma/prisma.service';

type Tx = ReturnType<typeof createTx>;

// Transaction client used by receivePurchase / cancelPurchase, including
// what the shared stock ledger helper needs.
function createTx() {
  return {
    $queryRaw: jest.fn(),
    purchase: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    purchaseItem: { update: jest.fn() },
    product: { findUnique: jest.fn() },
    stockMovement: { create: jest.fn().mockResolvedValue({ id: 1 }) },
  };
}

describe('PurchasesService', () => {
  let service: PurchasesService;
  let tx: Tx;

  const prismaMock = {
    $transaction: jest.fn(),
    purchase: { findUnique: jest.fn(), create: jest.fn() },
    supplier: { findFirst: jest.fn() },
    product: { findMany: jest.fn() },
  };

  // Stock on hand per product, updated by the fake UPDATE ... RETURNING.
  let stock: Record<number, number>;

  const purchase = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    purchaseNumber: 'PO-001',
    status: 'PENDING',
    items: [
      { id: 100, productId: 10, quantity: 5, receivedQuantity: 0 },
      { id: 101, productId: 11, quantity: 3, receivedQuantity: 0 },
    ],
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    stock = { 10: 0, 11: 2 };
    tx = createTx();

    // First $queryRaw = SELECT ... FOR UPDATE (row lock); the rest are the
    // ledger's guarded stock UPDATEs.
    tx.$queryRaw.mockImplementation(
      (strings: TemplateStringsArray, ...values: unknown[]) => {
        if (strings.join('').includes('FOR UPDATE')) {
          return Promise.resolve([{ id: values[0] }]);
        }
        const [change, productId] = values as [number, number];
        if (stock[productId] + change < 0) return Promise.resolve([]);
        stock[productId] += change;
        return Promise.resolve([{ quantity: stock[productId] }]);
      },
    );
    tx.purchase.update.mockImplementation(({ data }) =>
      Promise.resolve({ id: 1, ...data }),
    );

    prismaMock.$transaction.mockImplementation(
      (callback: (client: Tx) => Promise<unknown>) => callback(tx),
    );
    service = new PurchasesService(prismaMock as unknown as PrismaService);
  });

  describe('create', () => {
    const dto = {
      purchaseNumber: 'PO-9',
      supplierId: 1,
      items: [
        { productId: 10, quantity: 2, purchasePrice: 50 },
        { productId: 11, quantity: 1, purchasePrice: 20.5 },
      ],
    };

    it('creates the order with its total and the creating user', async () => {
      prismaMock.purchase.findUnique.mockResolvedValue(null);
      prismaMock.supplier.findFirst.mockResolvedValue({ id: 1 });
      prismaMock.product.findMany.mockResolvedValue([{ id: 10 }, { id: 11 }]);
      prismaMock.purchase.create.mockResolvedValue({ id: 5 });

      await service.create(dto, 3);

      expect(prismaMock.purchase.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            totalAmount: 120.5,
            createdById: 3,
          }),
        }),
      );
    });

    it('rejects the same product twice', async () => {
      await expect(
        service.create({
          ...dto,
          items: [dto.items[0], { ...dto.items[0], quantity: 1 }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a duplicate purchase number', async () => {
      prismaMock.purchase.findUnique.mockResolvedValue({ id: 1 });
      await expect(service.create(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('rejects an inactive product', async () => {
      prismaMock.purchase.findUnique.mockResolvedValue(null);
      prismaMock.supplier.findFirst.mockResolvedValue({ id: 1 });
      prismaMock.product.findMany.mockResolvedValue([{ id: 10 }]);
      await expect(service.create(dto)).rejects.toThrow(
        'Active product not found: 11',
      );
    });
  });

  describe('receivePurchase', () => {
    it('receives everything outstanding and marks the order RECEIVED', async () => {
      tx.purchase.findUniqueOrThrow.mockResolvedValue(purchase());

      const result = await service.receivePurchase(1, {}, 7);

      expect(stock).toEqual({ 10: 5, 11: 5 });
      expect(tx.purchaseItem.update).toHaveBeenCalledTimes(2);
      expect(tx.stockMovement.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'PURCHASE',
            productId: 11,
            quantity: 3,
            balanceBefore: 2,
            balanceAfter: 5,
            reference: 'PO-001',
            createdById: 7,
          }),
        }),
      );
      expect(result).toMatchObject({ status: 'RECEIVED' });
    });

    it('supports a partial receipt and marks the order PARTIALLY_RECEIVED', async () => {
      tx.purchase.findUniqueOrThrow.mockResolvedValue(purchase());

      const result = await service.receivePurchase(1, {
        items: [{ purchaseItemId: 100, quantity: 2 }],
      });

      expect(stock).toEqual({ 10: 2, 11: 2 });
      expect(tx.purchaseItem.update).toHaveBeenCalledWith({
        where: { id: 100 },
        data: { receivedQuantity: { increment: 2 } },
      });
      expect(result).toMatchObject({ status: 'PARTIALLY_RECEIVED' });
    });

    it('completes a partially received order with the remaining quantity', async () => {
      tx.purchase.findUniqueOrThrow.mockResolvedValue(
        purchase({
          status: 'PARTIALLY_RECEIVED',
          items: [
            { id: 100, productId: 10, quantity: 5, receivedQuantity: 2 },
            { id: 101, productId: 11, quantity: 3, receivedQuantity: 3 },
          ],
        }),
      );

      const result = await service.receivePurchase(1);

      // Only the 3 outstanding units of line 100 arrive
      expect(stock).toEqual({ 10: 3, 11: 2 });
      expect(tx.stockMovement.create).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({ status: 'RECEIVED' });
    });

    it('rejects receiving more than is outstanding', async () => {
      tx.purchase.findUniqueOrThrow.mockResolvedValue(purchase());

      await expect(
        service.receivePurchase(1, {
          items: [{ purchaseItemId: 101, quantity: 4 }],
        }),
      ).rejects.toThrow('Only 3 unit(s) are still outstanding on line 101');
      expect(stock).toEqual({ 10: 0, 11: 2 });
    });

    it('rejects a line from another purchase', async () => {
      tx.purchase.findUniqueOrThrow.mockResolvedValue(purchase());

      await expect(
        service.receivePurchase(1, {
          items: [{ purchaseItemId: 555, quantity: 1 }],
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it.each(['RECEIVED', 'CANCELLED'])(
      'rejects a %s purchase',
      async (status) => {
        tx.purchase.findUniqueOrThrow.mockResolvedValue(purchase({ status }));
        await expect(service.receivePurchase(1)).rejects.toBeInstanceOf(
          ConflictException,
        );
        expect(tx.stockMovement.create).not.toHaveBeenCalled();
      },
    );

    it('throws NotFoundException when the purchase does not exist', async () => {
      tx.$queryRaw.mockResolvedValueOnce([]);
      await expect(service.receivePurchase(99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('cancelPurchase', () => {
    it('cancels an open purchase and records who and why', async () => {
      tx.purchase.findUnique.mockResolvedValue(purchase());
      tx.purchase.updateMany.mockResolvedValue({ count: 1 });
      tx.purchase.findUniqueOrThrow.mockResolvedValue({ status: 'CANCELLED' });

      await service.cancelPurchase(1, { reason: 'Supplier out of stock' }, 4);

      expect(tx.purchase.updateMany).toHaveBeenCalledWith({
        where: { id: 1, status: { in: ['PENDING', 'PARTIALLY_RECEIVED'] } },
        data: expect.objectContaining({
          status: 'CANCELLED',
          cancelReason: 'Supplier out of stock',
          cancelledById: 4,
        }),
      });
    });

    it('rejects cancelling a purchase that is no longer open', async () => {
      tx.purchase.findUnique.mockResolvedValue(purchase({ status: 'RECEIVED' }));
      tx.purchase.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.cancelPurchase(1, { reason: 'Too late' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
