import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

// ============================================================
// Reconciliation and concurrency scenarios from the project brief,
// run against the real API and a real (test) PostgreSQL database:
//
//   create PO -> receive (partial, then rest) -> ledger updated
//   -> sell / dispatch -> return -> adjust / write off
//   -> reports reconcile to the ledger
//
// plus concurrent requests that must not corrupt stock, role checks
// and database-level integrity rules.
// ============================================================

const PASSWORD = 'E2e-Passw0rd!';
// Unique per run, so the test database never needs to be wiped.
const RUN = Date.now().toString(36).toUpperCase();

describe('Inventory workflow (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const token: Partial<Record<UserRole, string>> = {};

  let categoryId: number;
  let supplierId: number;
  let customerId: number;
  let productId: number;
  let purchaseId: number;
  let lineId: number;
  let soldSaleId: number;

  const api = () => request(app.getHttpServer());
  const as = (role: UserRole) => ({ Authorization: `Bearer ${token[role]}` });
  const stockOf = async (id: number) =>
    (await prisma.product.findUniqueOrThrow({ where: { id } })).quantity;

  beforeAll(async () => {
    prisma = new PrismaClient();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    // One user per role, then log each in through the API.
    const hash = await bcrypt.hash(PASSWORD, 4);
    for (const role of Object.values(UserRole)) {
      const email = `${role.toLowerCase()}.${RUN.toLowerCase()}@e2e.example.com`;
      await prisma.user.create({
        data: { name: `E2E ${role}`, email, role, password: hash },
      });
      const login = await api()
        .post('/auth/login')
        .send({ email, password: PASSWORD })
        .expect(201);
      token[role] = login.body.accessToken;
    }

    categoryId = (
      await api().post('/categories').set(as('ADMIN')).send({ name: `E2E Category ${RUN}` }).expect(201)
    ).body.id;
    supplierId = (
      await api().post('/suppliers').set(as('ADMIN')).send({ name: `E2E Supplier ${RUN}` }).expect(201)
    ).body.id;
    customerId = (
      await api().post('/customers').set(as('ADMIN')).send({ name: `E2E Customer ${RUN}` }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('products', () => {
    it('creates a product with unit, location, variant and opening stock in the ledger', async () => {
      const res = await api()
        .post('/products')
        .set(as('INVENTORY_MANAGER'))
        .send({
          name: 'E2E Widget',
          sku: `E2E-WIDGET-${RUN}`,
          variant: 'Red',
          unit: 'Box',
          location: 'Main Warehouse - A1',
          price: 50,
          costPrice: 30,
          quantity: 10,
          minStock: 5,
          categoryId,
        })
        .expect(201);

      productId = res.body.id;
      expect(res.body).toMatchObject({
        quantity: 10,
        unit: 'box',
        variant: 'Red',
        location: 'Main Warehouse - A1',
      });

      const movements = await prisma.stockMovement.findMany({ where: { productId } });
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        type: 'OPENING',
        quantity: 10,
        balanceBefore: 0,
        balanceAfter: 10,
      });
      expect(movements[0].createdById).not.toBeNull();
    });

    it('rejects invalid input (negative price, duplicate SKU)', async () => {
      await api()
        .post('/products')
        .set(as('ADMIN'))
        .send({ name: 'Bad', sku: `BAD-${RUN}`, price: -1, costPrice: 1, categoryId })
        .expect(400);

      await api()
        .post('/products')
        .set(as('ADMIN'))
        .send({ name: 'Dup', sku: `E2E-WIDGET-${RUN}`, price: 1, costPrice: 1, categoryId })
        .expect(409);
    });
  });

  describe('purchase order and goods receipt', () => {
    it('creates a purchase order with an expected date', async () => {
      const res = await api()
        .post('/purchases')
        .set(as('INVENTORY_MANAGER'))
        .send({
          purchaseNumber: `E2E-PO-${RUN}`,
          supplierId,
          expectedDate: '2030-01-15',
          items: [{ productId, quantity: 20, purchasePrice: 30 }],
        })
        .expect(201);

      purchaseId = res.body.id;
      lineId = res.body.items[0].id;
      expect(res.body.status).toBe('PENDING');
      expect(res.body.createdBy.name).toBe('E2E INVENTORY_MANAGER');
      // Ordering alone does not change stock
      expect(await stockOf(productId)).toBe(10);
    });

    it('shows the ordered quantity as incoming stock', async () => {
      const res = await api().get('/inventory').set(as('SALES_STAFF')).expect(200);
      const row = res.body.find((p: { id: number }) => p.id === productId);
      expect(row).toMatchObject({ onHand: 10, incoming: 20, reserved: 0, available: 10 });
    });

    it('receives part of the order', async () => {
      const res = await api()
        .patch(`/purchases/${purchaseId}/receive`)
        .set(as('INVENTORY_MANAGER'))
        .send({ items: [{ purchaseItemId: lineId, quantity: 5 }], notes: 'First pallet' })
        .expect(200);

      expect(res.body.status).toBe('PARTIALLY_RECEIVED');
      expect(res.body.items[0].receivedQuantity).toBe(5);
      expect(await stockOf(productId)).toBe(15);
    });

    it('refuses to receive more than is outstanding', async () => {
      await api()
        .patch(`/purchases/${purchaseId}/receive`)
        .set(as('INVENTORY_MANAGER'))
        .send({ items: [{ purchaseItemId: lineId, quantity: 16 }] })
        .expect(409);
      expect(await stockOf(productId)).toBe(15);
    });

    it('receives the rest exactly once when five requests arrive together', async () => {
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          api().patch(`/purchases/${purchaseId}/receive`).set(as('ADMIN')).send({}),
        ),
      );

      const statuses = results.map((r) => r.status).sort((x, y) => x - y);
      expect(statuses).toEqual([200, 409, 409, 409, 409]);
      expect(await stockOf(productId)).toBe(30);

      const purchase = await prisma.purchase.findUniqueOrThrow({ where: { id: purchaseId } });
      expect(purchase.status).toBe('RECEIVED');
    });

    it('cannot cancel a fully received purchase', async () => {
      await api()
        .patch(`/purchases/${purchaseId}/cancel`)
        .set(as('ADMIN'))
        .send({ reason: 'Too late' })
        .expect(409);
    });
  });

  describe('sales, reservations and dispatch', () => {
    let saleA: number;
    let saleB: number;

    it('reserves stock for pending sales and refuses to oversell', async () => {
      const sell = (invoiceNumber: string, quantity: number) =>
        api()
          .post('/sales')
          .set(as('SALES_STAFF'))
          .send({ invoiceNumber, customerId, items: [{ productId, quantity, sellingPrice: 50 }] });

      saleA = (await sell(`E2E-INV-A-${RUN}`, 10).expect(201)).body.id;
      saleB = (await sell(`E2E-INV-B-${RUN}`, 10).expect(201)).body.id;
      soldSaleId = (await sell(`E2E-INV-C-${RUN}`, 6).expect(201)).body.id;

      // 30 on hand, 26 reserved -> only 4 available
      const tooMuch = await sell(`E2E-INV-D-${RUN}`, 5).expect(409);
      expect(tooMuch.body.message).toContain('Only 4 unit(s)');

      const inventory = await api().get('/inventory').set(as('SALES_STAFF')).expect(200);
      const row = inventory.body.find((p: { id: number }) => p.id === productId);
      expect(row).toMatchObject({ onHand: 30, reserved: 26, available: 4 });
    });

    it('completes a sale exactly once when it is submitted five times at once', async () => {
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          api().patch(`/sales/${soldSaleId}/complete`).set(as('SALES_STAFF')),
        ),
      );

      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(await stockOf(productId)).toBe(24);
    });

    it('never lets two concurrent sales take more stock than exists', async () => {
      // Write off stock so only one of the two pending sales (10 each) fits
      await api()
        .post('/inventory/adjustments')
        .set(as('INVENTORY_MANAGER'))
        .send({ productId, quantity: -9, reason: 'Water damage', type: 'DAMAGE' })
        .expect(201);
      expect(await stockOf(productId)).toBe(15);

      const [a, b] = await Promise.all([
        api().patch(`/sales/${saleA}/complete`).set(as('SALES_STAFF')),
        api().patch(`/sales/${saleB}/complete`).set(as('SALES_STAFF')),
      ]);

      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([200, 409]);
      expect(await stockOf(productId)).toBe(5);

      // The failed sale was rolled back completely: still pending
      const failedId = a.status === 409 ? saleA : saleB;
      const failed = await prisma.sale.findUniqueOrThrow({ where: { id: failedId } });
      expect(failed.status).toBe('PENDING');
    });

    it('cancels the pending sale and releases its reservation', async () => {
      const pending = await prisma.sale.findFirstOrThrow({
        where: { id: { in: [saleA, saleB] }, status: 'PENDING' },
      });

      const res = await api()
        .patch(`/sales/${pending.id}/cancel`)
        .set(as('SALES_STAFF'))
        .send({ reason: 'Customer changed mind' })
        .expect(200);
      expect(res.body).toMatchObject({ status: 'CANCELLED', cancelReason: 'Customer changed mind' });

      // A completed sale cannot be cancelled -- it needs a return
      await api()
        .patch(`/sales/${soldSaleId}/cancel`)
        .set(as('SALES_STAFF'))
        .send({ reason: 'x' })
        .expect(409);
    });

    it('never reserves more than is on hand when eight sales are created at once', async () => {
      // A separate product with 10 units, so the other tests' figures stay the same
      const product = await api()
        .post('/products')
        .set(as('INVENTORY_MANAGER'))
        .send({ name: 'E2E Gadget', sku: `E2E-GADGET-${RUN}`, price: 20, costPrice: 10, quantity: 10, categoryId })
        .expect(201);

      // 8 sales of 3 units each arrive together: only 3 fit (9 of 10 units)
      const results = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          api()
            .post('/sales')
            .set(as('SALES_STAFF'))
            .send({
              invoiceNumber: `E2E-RACE-${i}-${RUN}`,
              customerId,
              items: [{ productId: product.body.id, quantity: 3, sellingPrice: 20 }],
            }),
        ),
      );

      expect(results.filter((r) => r.status === 201)).toHaveLength(3);
      expect(results.filter((r) => r.status === 409)).toHaveLength(5);

      const inventory = await api().get('/inventory').set(as('SALES_STAFF')).expect(200);
      const row = inventory.body.find((p: { id: number }) => p.id === product.body.id);
      expect(row).toMatchObject({ onHand: 10, reserved: 9, available: 1 });
    });
  });

  describe('returns and adjustments', () => {
    it('restores returned stock and refuses to return more than was sold', async () => {
      const sale = await prisma.sale.findUniqueOrThrow({
        where: { id: soldSaleId },
        include: { items: true },
      });
      const saleItemId = sale.items[0].id;

      await api()
        .post('/sales/returns')
        .set(as('SALES_STAFF'))
        .send({ returnNumber: `E2E-RET-1-${RUN}`, saleId: soldSaleId, items: [{ saleItemId, quantity: 2 }] })
        .expect(201);
      expect(await stockOf(productId)).toBe(7);

      await api()
        .post('/sales/returns')
        .set(as('SALES_STAFF'))
        .send({ returnNumber: `E2E-RET-2-${RUN}`, saleId: soldSaleId, items: [{ saleItemId, quantity: 5 }] })
        .expect(409);
      expect(await stockOf(productId)).toBe(7);
    });

    it('never goes negative under 20 concurrent -1 adjustments on 7 units', async () => {
      const results = await Promise.all(
        Array.from({ length: 20 }, () =>
          api()
            .post('/inventory/adjustments')
            .set(as('INVENTORY_MANAGER'))
            .send({ productId, quantity: -1, reason: 'Concurrent count' }),
        ),
      );

      expect(results.filter((r) => r.status === 201)).toHaveLength(7);
      expect(results.filter((r) => r.status === 400)).toHaveLength(13);
      expect(await stockOf(productId)).toBe(0);
    });

    it('brings stock back with a positive count correction', async () => {
      await api()
        .post('/inventory/adjustments')
        .set(as('ADMIN'))
        .send({ productId, quantity: 12, reason: 'Recount' })
        .expect(201);
      expect(await stockOf(productId)).toBe(12);
    });
  });

  describe('reports reconcile to the ledger', () => {
    it('product ledger: opening + movements = closing = stock on hand', async () => {
      const res = await api()
        .get(`/inventory/ledger?productId=${productId}`)
        .set(as('SALES_STAFF'))
        .expect(200);

      const sum = res.body.movements.reduce(
        (total: number, m: { quantity: number }) => total + m.quantity,
        0,
      );
      expect(res.body.openingBalance + sum).toBe(res.body.closingBalance);
      expect(res.body.closingBalance).toBe(12);
      expect(res.body.balanced).toBe(true);
      expect(res.body.totals).toMatchObject({
        OPENING: 10,
        PURCHASE: 20,
        SALE: -16,
        RETURN: 2,
        DAMAGE: -9,
        ADJUSTMENT: 5,
      });

      // Every movement's running balance follows from the previous one
      let balance = 0;
      for (const m of res.body.movements) {
        expect(m.balanceBefore).toBe(balance);
        balance = m.balanceAfter;
        expect(m.createdBy).not.toBeNull();
      }
    });

    it('reconciliation report finds no differences', async () => {
      const res = await api()
        .get('/inventory/reconciliation')
        .set(as('INVENTORY_MANAGER'))
        .expect(200);
      expect(res.body).toMatchObject({ reconciled: true, mismatched: 0 });
    });

    it('valuation uses quantity x cost price', async () => {
      const res = await api().get('/inventory/valuation').set(as('ADMIN')).expect(200);
      const row = res.body.products.find((p: { id: number }) => p.id === productId);
      expect(row).toMatchObject({ quantity: 12, costValue: 360, retailValue: 600 });
    });
  });

  describe('permissions', () => {
    it('requires a login', async () => {
      await api().get('/inventory').expect(401);
    });

    it('stops sales staff creating purchases, adjusting stock or seeing valuation', async () => {
      await api()
        .post('/purchases')
        .set(as('SALES_STAFF'))
        .send({ purchaseNumber: 'X', supplierId, items: [{ productId, quantity: 1, purchasePrice: 1 }] })
        .expect(403);
      await api()
        .post('/inventory/adjustments')
        .set(as('SALES_STAFF'))
        .send({ productId, quantity: 1, reason: 'x' })
        .expect(403);
      await api().get('/inventory/valuation').set(as('SALES_STAFF')).expect(403);
    });

    it('stops inventory managers creating sales and non-admins managing users', async () => {
      await api()
        .post('/sales')
        .set(as('INVENTORY_MANAGER'))
        .send({ invoiceNumber: 'X', customerId, items: [{ productId, quantity: 1, sellingPrice: 1 }] })
        .expect(403);
      await api().get('/users').set(as('INVENTORY_MANAGER')).expect(403);
    });
  });

  describe('database integrity rules', () => {
    it('refuses to edit or delete a ledger entry', async () => {
      const movement = await prisma.stockMovement.findFirstOrThrow({ where: { productId } });
      await expect(
        prisma.stockMovement.update({ where: { id: movement.id }, data: { quantity: 999 } }),
      ).rejects.toThrow(/cannot be changed or deleted/);
      await expect(
        prisma.stockMovement.delete({ where: { id: movement.id } }),
      ).rejects.toThrow(/cannot be changed or deleted/);
    });

    it('refuses negative stock even when written directly', async () => {
      await expect(
        prisma.product.update({ where: { id: productId }, data: { quantity: -1 } }),
      ).rejects.toThrow(/Product_quantity_non_negative/);
    });
  });
});
