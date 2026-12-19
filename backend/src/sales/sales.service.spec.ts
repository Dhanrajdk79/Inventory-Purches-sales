import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { SalesService } from './sales.service';
import { PrismaService } from '../prisma/prisma.service';

type Tx = ReturnType<typeof createTx>;

function createTx() {
  return {
    $queryRaw: jest.fn(),
    sale: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    product: { findUnique: jest.fn(), findMany: jest.fn() },
    saleItem: { groupBy: jest.fn() },
    stockMovement: { create: jest.fn().mockResolvedValue({ id: 1 }) },
  };
}

describe('SalesService', () => {
  let service: SalesService;
  let tx: Tx;
  let stock: Record<number, number>;

  const prismaMock = {
    $transaction: jest.fn(),
    sale: {
      findUnique: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    customer: { findFirst: jest.fn() },
  };

  const sale = {
    id: 1,
    invoiceNumber: 'INV-001',
    status: 'PENDING',
    items: [
      { productId: 10, quantity: 2 },
      { productId: 11, quantity: 3 },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    stock = { 10: 5, 11: 3 };
    tx = createTx();

    // The ledger's guarded UPDATE: refuses to go below zero.
    tx.$queryRaw.mockImplementation(
      (_strings: TemplateStringsArray, ...values: unknown[]) => {
        const [change, productId] = values as [number, number];
        if (stock[productId] + change < 0) return Promise.resolve([]);
        stock[productId] += change;
        return Promise.resolve([{ quantity: stock[productId] }]);
      },
    );
    tx.product.findUnique.mockImplementation(({ where }) =>
      Promise.resolve({
        name: `Product ${where.id}`,
        sku: `SKU-${where.id}`,
        quantity: stock[where.id],
        isActive: true,
      }),
    );

    prismaMock.$transaction.mockImplementation(
      (callback: (client: Tx) => Promise<unknown>) => callback(tx),
    );
    service = new SalesService(prismaMock as unknown as PrismaService);
  });

  describe('create', () => {
    const dto = {
      invoiceNumber: 'INV-9',
      customerId: 1,
      items: [{ productId: 10, quantity: 3, sellingPrice: 100 }],
    };

    beforeEach(() => {
      prismaMock.sale.findUnique.mockResolvedValue(null);
      prismaMock.customer.findFirst.mockResolvedValue({ id: 1 });
      // the row lock inside the transaction
      tx.$queryRaw.mockResolvedValue([]);
      tx.product.findMany.mockResolvedValue([
        { id: 10, name: 'Mouse', sku: 'MS-1', quantity: 5 },
      ]);
    });

    it('creates a pending sale when enough stock is available', async () => {
      tx.saleItem.groupBy.mockResolvedValue([]);
      tx.sale.create.mockResolvedValue({ id: 2 });

      await service.create(dto, 8);

      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
      expect(tx.sale.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ totalAmount: 300, createdById: 8 }),
        }),
      );
    });

    it('rejects selling stock already reserved by other pending sales', async () => {
      // 5 on hand, 4 reserved -> only 1 available
      tx.saleItem.groupBy.mockResolvedValue([
        { productId: 10, _sum: { quantity: 4 } },
      ]);

      await expect(service.create(dto)).rejects.toThrow(
        'Only 1 unit(s) of Mouse (MS-1) are available',
      );
      expect(tx.sale.create).not.toHaveBeenCalled();
    });

    it('rejects the same product twice', async () => {
      await expect(
        service.create({ ...dto, items: [dto.items[0], dto.items[0]] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects an inactive customer', async () => {
      prismaMock.customer.findFirst.mockResolvedValue(null);
      await expect(service.create(dto)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('completeSale', () => {
    it('completes a pending sale, deducts stock and records who did it', async () => {
      tx.sale.findUnique.mockResolvedValue(sale);
      tx.sale.updateMany.mockResolvedValue({ count: 1 });
      tx.sale.findUniqueOrThrow.mockResolvedValue({ ...sale, status: 'COMPLETED' });

      const result = await service.completeSale(1, 6);

      expect(result).toMatchObject({ status: 'COMPLETED' });
      expect(stock).toEqual({ 10: 3, 11: 0 });
      expect(tx.sale.updateMany).toHaveBeenCalledWith({
        where: { id: 1, status: 'PENDING' },
        data: expect.objectContaining({ status: 'COMPLETED', completedById: 6 }),
      });
      expect(tx.stockMovement.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'SALE',
            quantity: -3,
            balanceBefore: 3,
            balanceAfter: 0,
            reference: 'INV-001',
            createdById: 6,
          }),
        }),
      );
    });

    it('rejects a sale when stock is insufficient', async () => {
      stock[11] = 1;
      tx.sale.findUnique.mockResolvedValue(sale);
      tx.sale.updateMany.mockResolvedValue({ count: 1 });

      await expect(service.completeSale(1)).rejects.toThrow(
        'Insufficient stock for Product 11 (SKU-11): 1 on hand, 3 needed',
      );
    });

    it('should reject when another request has already claimed the sale', async () => {
      tx.sale.findUnique.mockResolvedValue(sale);
      tx.sale.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.completeSale(1)).rejects.toThrow(
        new ConflictException('Sale has already been processed'),
      );
      expect(tx.stockMovement.create).not.toHaveBeenCalled();
    });

    it('should reject a sale that is not pending', async () => {
      tx.sale.findUnique.mockResolvedValue({ ...sale, status: 'COMPLETED' });

      await expect(service.completeSale(1)).rejects.toThrow(
        new ConflictException('Only pending sales can be completed'),
      );
    });

    it('should throw NotFoundException when sale does not exist', async () => {
      tx.sale.findUnique.mockResolvedValue(null);
      await expect(service.completeSale(99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('cancelSale', () => {
    it('cancels a pending sale without touching stock', async () => {
      prismaMock.sale.findUnique.mockResolvedValue(sale);
      prismaMock.sale.updateMany.mockResolvedValue({ count: 1 });

      await service.cancelSale(1, { reason: 'Customer changed mind' }, 2);

      expect(prismaMock.sale.updateMany).toHaveBeenCalledWith({
        where: { id: 1, status: 'PENDING' },
        data: expect.objectContaining({
          status: 'CANCELLED',
          cancelReason: 'Customer changed mind',
          cancelledById: 2,
        }),
      });
      expect(tx.$queryRaw).not.toHaveBeenCalled();
    });

    it('rejects cancelling a completed sale', async () => {
      prismaMock.sale.findUnique.mockResolvedValue({ ...sale, status: 'COMPLETED' });
      prismaMock.sale.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.cancelSale(1, { reason: 'Too late' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
