import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { SalesReturnService } from './sales-return.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SalesReturnService', () => {
  let service: SalesReturnService;
  let stock: Record<number, number>;

  const tx = {
    $queryRaw: jest.fn(),
    saleReturn: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    sale: { findUnique: jest.fn() },
    saleItem: { findFirst: jest.fn() },
    saleReturnItem: { aggregate: jest.fn() },
    product: { findUnique: jest.fn() },
    stockMovement: { create: jest.fn() },
  };

  const prismaMock = { $transaction: jest.fn() };

  const saleItem = {
    id: 30,
    saleId: 1,
    productId: 10,
    quantity: 4,
    sellingPrice: '25.00',
    product: { name: 'Lamp' },
  };

  const dto = {
    returnNumber: 'RET-1',
    saleId: 1,
    items: [{ saleItemId: 30, quantity: 2 }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    stock = { 10: 1 };
    tx.$queryRaw.mockImplementation(
      (_s: TemplateStringsArray, ...values: unknown[]) => {
        const [change, productId] = values as [number, number];
        stock[productId] += change;
        return Promise.resolve([{ quantity: stock[productId] }]);
      },
    );
    tx.saleReturn.findUnique
      .mockResolvedValueOnce(null) // duplicate-number check
      .mockResolvedValueOnce({ id: 5, returnNumber: 'RET-1' }); // final read
    tx.sale.findUnique.mockResolvedValue({
      id: 1,
      invoiceNumber: 'INV-1',
      status: 'COMPLETED',
    });
    tx.saleItem.findFirst.mockResolvedValue(saleItem);
    tx.saleReturnItem.aggregate.mockResolvedValue({ _sum: { quantity: 1 } });
    tx.saleReturn.create.mockResolvedValue({ id: 5 });
    tx.stockMovement.create.mockResolvedValue({ id: 1 });
    prismaMock.$transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    service = new SalesReturnService(prismaMock as unknown as PrismaService);
  });

  it('restores stock through the ledger and records the user', async () => {
    await service.create(dto, 3);

    expect(stock[10]).toBe(3);
    expect(tx.saleReturn.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ totalAmount: 50, createdById: 3 }),
      }),
    );
    expect(tx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'RETURN',
          quantity: 2,
          balanceBefore: 1,
          balanceAfter: 3,
          reference: 'RET-1',
          createdById: 3,
        }),
      }),
    );
  });

  it('rejects returning more than was sold minus earlier returns', async () => {
    // 4 sold, 1 already returned -> 3 left
    await expect(
      service.create({ ...dto, items: [{ saleItemId: 30, quantity: 4 }] }),
    ).rejects.toThrow('Only 3 units can be returned for Lamp');
    expect(stock[10]).toBe(1);
  });

  it('rejects a return against a sale that is not completed', async () => {
    tx.sale.findUnique.mockResolvedValue({ id: 1, status: 'PENDING' });
    await expect(service.create(dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rejects an item from another sale', async () => {
    tx.saleItem.findFirst.mockResolvedValue(null);
    await expect(service.create(dto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rejects the same sale item twice in one return', async () => {
    await expect(
      service.create({ ...dto, items: [dto.items[0], dto.items[0]] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
