// ============================================================
// Demo data: three demo users (one per role) and ~60 days of realistic
// stock activity -- opening stock, purchase orders (received, partially
// received, pending, cancelled), sales (completed, pending, cancelled),
// returns, a stock-count correction and a damage write-off.
//
// Every stock change goes through the same ledger helper the API uses,
// in date order, so the ledger reconciles exactly with stock on hand.
//
// Run on an EMPTY database:  npm run db:reset   (wipes, migrates, seeds)
//                       or:  npm run db:seed
// All names, emails and phone numbers are fictitious.
// ============================================================
import 'dotenv/config';
import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { recordStockMovement } from '../src/inventory/stock-ledger';

const prisma = new PrismaClient();

// Safe, shared demo password (override with DEMO_PASSWORD).
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'Demo@12345';

// A date `daysAgo` days before now at the given hour (negative = future).
const day = (daysAgo: number, hour = 11) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);
  return date;
};

type ProductSeed = {
  sku: string;
  name: string;
  variant?: string;
  unit: string;
  location: string;
  category: string;
  costPrice: number;
  price: number;
  minStock: number;
  opening: number;
  description?: string;
};

const PRODUCTS: ProductSeed[] = [
  { sku: 'ELEC-MOUSE-WL', name: 'Wireless Mouse', unit: 'pcs', location: 'Main Warehouse - A1', category: 'Electronics', costPrice: 350, price: 599, minStock: 10, opening: 40 },
  { sku: 'ELEC-KB-USB', name: 'USB Keyboard', unit: 'pcs', location: 'Main Warehouse - A1', category: 'Electronics', costPrice: 450, price: 799, minStock: 8, opening: 25 },
  { sku: 'ELEC-HDMI-2M', name: 'HDMI Cable 2 m', unit: 'pcs', location: 'Main Warehouse - A2', category: 'Electronics', costPrice: 120, price: 249, minStock: 15, opening: 60 },
  { sku: 'ELEC-PB-10K', name: 'Power Bank 10000 mAh', unit: 'pcs', location: 'Main Warehouse - A2', category: 'Electronics', costPrice: 900, price: 1499, minStock: 5, opening: 6 },
  { sku: 'STAT-A4-REAM', name: 'A4 Copier Paper (500 sheets)', unit: 'ream', location: 'Main Warehouse - B1', category: 'Stationery', costPrice: 220, price: 320, minStock: 20, opening: 80 },
  { sku: 'STAT-PEN-BLUE', name: 'Ballpoint Pen, Blue (box of 10)', unit: 'box', location: 'Main Warehouse - B1', category: 'Stationery', costPrice: 90, price: 150, minStock: 10, opening: 30 },
  { sku: 'STAT-NOTE-A5', name: 'A5 Ruled Notebook', unit: 'pcs', location: 'Main Warehouse - B2', category: 'Stationery', costPrice: 35, price: 60, minStock: 25, opening: 100 },
  { sku: 'GROC-RICE-BAS', name: 'Basmati Rice', unit: 'kg', location: 'Dry Store - C1', category: 'Groceries', costPrice: 85, price: 120, minStock: 50, opening: 200 },
  { sku: 'GROC-OIL-SUN', name: 'Sunflower Oil', unit: 'litre', location: 'Dry Store - C1', category: 'Groceries', costPrice: 140, price: 185, minStock: 30, opening: 90 },
  { sku: 'GROC-TEA-500', name: 'Assam Tea 500 g', unit: 'pcs', location: 'Dry Store - C2', category: 'Groceries', costPrice: 210, price: 299, minStock: 12, opening: 0 },
  { sku: 'APP-TSH-RED-M', name: 'Cotton T-Shirt', variant: 'Red / M', unit: 'pcs', location: 'Main Warehouse - D1', category: 'Apparel', costPrice: 180, price: 399, minStock: 10, opening: 30 },
  { sku: 'APP-TSH-RED-L', name: 'Cotton T-Shirt', variant: 'Red / L', unit: 'pcs', location: 'Main Warehouse - D1', category: 'Apparel', costPrice: 180, price: 399, minStock: 10, opening: 30 },
  { sku: 'APP-TSH-BLU-M', name: 'Cotton T-Shirt', variant: 'Blue / M', unit: 'pcs', location: 'Main Warehouse - D2', category: 'Apparel', costPrice: 180, price: 399, minStock: 10, opening: 20 },
  { sku: 'FURN-CHAIR-ERG', name: 'Ergonomic Office Chair', unit: 'pcs', location: 'Warehouse 2 - Bay 3', category: 'Furniture', costPrice: 4200, price: 6499, minStock: 3, opening: 8 },
  { sku: 'FURN-DESK-120', name: 'Office Desk 120 cm', unit: 'pcs', location: 'Warehouse 2 - Bay 3', category: 'Furniture', costPrice: 5200, price: 7999, minStock: 2, opening: 3 },
];

async function main() {
  if ((await prisma.user.count()) > 0) {
    throw new Error(
      'The database already has data. Run "npm run db:reset" to wipe it and load the demo data.',
    );
  }

  // ---------- Users (one per role) ----------
  const password = await bcrypt.hash(DEMO_PASSWORD, 12);
  const makeUser = (name: string, email: string, role: UserRole) =>
    prisma.user.create({ data: { name, email, role, password } });

  const admin = await makeUser('Demo Admin', 'admin@example.com', 'ADMIN');
  const manager = await makeUser(
    'Demo Inventory Manager',
    'manager@example.com',
    'INVENTORY_MANAGER',
  );
  const sales = await makeUser('Demo Sales Staff', 'sales@example.com', 'SALES_STAFF');
  await prisma.user.create({
    data: {
      name: 'Former Employee',
      email: 'inactive@example.com',
      role: 'SALES_STAFF',
      password,
      isActive: false,
    },
  });

  // ---------- Master data ----------
  const categoryNames = ['Electronics', 'Stationery', 'Groceries', 'Apparel', 'Furniture'];
  const categories = new Map<string, number>();
  for (const name of categoryNames) {
    const category = await prisma.category.create({
      data: { name, description: `${name} products`, createdAt: day(62) },
    });
    categories.set(name, category.id);
  }

  const supplier = async (name: string, contactPerson: string, phone: string, address: string) =>
    (
      await prisma.supplier.create({
        data: {
          name,
          contactPerson,
          phone,
          address,
          email: `orders@${name.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`,
          createdAt: day(62),
        },
      })
    ).id;

  const techDistributors = await supplier('Tech Distributors', 'R. Mehta', '+91 90000 10001', 'Industrial Estate, Pune');
  const paperHouse = await supplier('Paper House Supplies', 'S. Iyer', '+91 90000 10002', 'MG Road, Bengaluru');
  const freshFoods = await supplier('Fresh Foods Wholesale', 'A. Khan', '+91 90000 10003', 'APMC Market, Mumbai');
  await supplier('Comfort Furniture Co.', 'P. Das', '+91 90000 10004', 'Sector 18, Noida');

  const customer = async (name: string, phone: string, address: string) =>
    (
      await prisma.customer.create({
        data: {
          name,
          phone,
          address,
          email: `accounts@${name.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`,
          createdAt: day(62),
        },
      })
    ).id;

  const acme = await customer('Acme Traders', '+91 90000 20001', 'Camp, Pune');
  const brightSchool = await customer('Bright Future School', '+91 90000 20002', 'Kothrud, Pune');
  const greenCafe = await customer('Green Leaf Cafe', '+91 90000 20003', 'Baner, Pune');
  const cityOffice = await customer('City Office Solutions', '+91 90000 20004', 'Hinjewadi, Pune');
  const walkIn = await customer('Walk-in Customer', '+91 90000 20005', 'Counter sale');

  // ---------- Products + opening stock (day -60) ----------
  const productId = new Map<string, number>();
  for (const p of PRODUCTS) {
    const product = await prisma.product.create({
      data: {
        sku: p.sku,
        name: p.name,
        variant: p.variant,
        unit: p.unit,
        location: p.location,
        description: p.description,
        costPrice: p.costPrice,
        price: p.price,
        minStock: p.minStock,
        categoryId: categories.get(p.category)!,
        createdAt: day(60, 9),
      },
    });
    productId.set(p.sku, product.id);

    if (p.opening > 0) {
      await prisma.$transaction((tx) =>
        recordStockMovement(tx, {
          productId: product.id,
          quantity: p.opening,
          type: 'OPENING',
          reference: `OPENING-${p.sku}`,
          notes: 'Opening stock recorded when product was created',
          userId: manager.id,
          occurredAt: day(60, 9),
        }),
      );
    }
  }
  const pid = (sku: string) => productId.get(sku)!;
  const priceOf = (sku: string) => PRODUCTS.find((p) => p.sku === sku)!.price;

  // ---------- Helpers mirroring the API workflows ----------
  type Line = [sku: string, quantity: number, price: number];

  const createPurchase = (
    purchaseNumber: string,
    supplierId: number,
    lines: Line[],
    createdDaysAgo: number,
    expectedDaysAgo: number,
    notes?: string,
  ) =>
    prisma.purchase.create({
      data: {
        purchaseNumber,
        supplierId,
        notes,
        purchaseDate: day(createdDaysAgo, 10),
        createdAt: day(createdDaysAgo, 10),
        expectedDate: day(expectedDaysAgo, 10),
        totalAmount: lines.reduce((s, [, q, price]) => s + q * price, 0),
        createdById: manager.id,
        items: {
          create: lines.map(([sku, quantity, purchasePrice]) => ({
            productId: pid(sku),
            quantity,
            purchasePrice,
            subtotal: quantity * purchasePrice,
          })),
        },
      },
      include: { items: true },
    });

  // Receive given quantities per SKU (omit = everything outstanding).
  const receive = async (
    purchaseNumber: string,
    daysAgo: number,
    only?: Record<string, number>,
  ) => {
    await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUniqueOrThrow({
        where: { purchaseNumber },
        include: { items: true },
      });
      let outstandingAfter = 0;
      for (const item of purchase.items) {
        const sku = PRODUCTS.find((p) => pid(p.sku) === item.productId)!.sku;
        const left = item.quantity - item.receivedQuantity;
        const qty = only ? (only[sku] ?? 0) : left;
        outstandingAfter += left - qty;
        if (qty === 0) continue;
        await tx.purchaseItem.update({
          where: { id: item.id },
          data: { receivedQuantity: { increment: qty } },
        });
        await recordStockMovement(tx, {
          productId: item.productId,
          quantity: qty,
          type: 'PURCHASE',
          reference: purchaseNumber,
          notes: 'Goods received against purchase order',
          userId: manager.id,
          occurredAt: day(daysAgo, 15),
        });
      }
      await tx.purchase.update({
        where: { id: purchase.id },
        data: {
          status: outstandingAfter === 0 ? 'RECEIVED' : 'PARTIALLY_RECEIVED',
          receivedAt: day(daysAgo, 15),
        },
      });
    });
  };

  const createSale = (
    invoiceNumber: string,
    customerId: number,
    lines: [sku: string, quantity: number][],
    daysAgo: number,
    notes?: string,
  ) =>
    prisma.sale.create({
      data: {
        invoiceNumber,
        customerId,
        notes,
        saleDate: day(daysAgo, 12),
        createdAt: day(daysAgo, 12),
        totalAmount: lines.reduce((s, [sku, q]) => s + q * priceOf(sku), 0),
        createdById: sales.id,
        items: {
          create: lines.map(([sku, quantity]) => ({
            productId: pid(sku),
            quantity,
            sellingPrice: priceOf(sku),
            subtotal: quantity * priceOf(sku),
          })),
        },
      },
    });

  const completeSale = (invoiceNumber: string, daysAgo: number) =>
    prisma.$transaction(async (tx) => {
      const sale = await tx.sale.update({
        where: { invoiceNumber },
        data: {
          status: 'COMPLETED',
          completedAt: day(daysAgo, 16),
          completedById: sales.id,
        },
        include: { items: true },
      });
      for (const item of sale.items) {
        await recordStockMovement(tx, {
          productId: item.productId,
          quantity: -item.quantity,
          type: 'SALE',
          reference: invoiceNumber,
          notes: 'Stock dispatched for completed sale',
          userId: sales.id,
          occurredAt: day(daysAgo, 16),
        });
      }
    });

  const saleAndComplete = async (
    invoiceNumber: string,
    customerId: number,
    lines: [string, number][],
    daysAgo: number,
  ) => {
    await createSale(invoiceNumber, customerId, lines, daysAgo);
    await completeSale(invoiceNumber, daysAgo);
  };

  const saleReturn = (
    returnNumber: string,
    invoiceNumber: string,
    lines: [sku: string, quantity: number][],
    daysAgo: number,
    notes: string,
  ) =>
    prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUniqueOrThrow({
        where: { invoiceNumber },
        include: { items: true },
      });
      const items = lines.map(([sku, quantity]) => {
        const saleItem = sale.items.find((i) => i.productId === pid(sku))!;
        const price = Number(saleItem.sellingPrice);
        return { saleItem, quantity, price };
      });
      await tx.saleReturn.create({
        data: {
          returnNumber,
          saleId: sale.id,
          notes,
          returnDate: day(daysAgo, 13),
          createdAt: day(daysAgo, 13),
          totalAmount: items.reduce((s, i) => s + i.quantity * i.price, 0),
          createdById: sales.id,
          items: {
            create: items.map((i) => ({
              saleItemId: i.saleItem.id,
              productId: i.saleItem.productId,
              quantity: i.quantity,
              sellingPrice: i.price,
              subtotal: i.quantity * i.price,
            })),
          },
        },
      });
      for (const i of items) {
        await recordStockMovement(tx, {
          productId: i.saleItem.productId,
          quantity: i.quantity,
          type: 'RETURN',
          reference: returnNumber,
          notes: `Stock restored from sales return ${returnNumber} (invoice ${invoiceNumber})`,
          userId: sales.id,
          occurredAt: day(daysAgo, 13),
        });
      }
    });

  const adjust = (
    sku: string,
    quantity: number,
    type: 'ADJUSTMENT' | 'DAMAGE',
    reason: string,
    daysAgo: number,
  ) =>
    prisma.$transaction((tx) =>
      recordStockMovement(tx, {
        productId: pid(sku),
        quantity,
        type,
        reference: `${type === 'DAMAGE' ? 'DMG' : 'ADJ'}-${day(daysAgo).getTime()}`,
        notes: reason,
        userId: manager.id,
        occurredAt: day(daysAgo, 17),
      }),
    );

  // ---------- Timeline, oldest first ----------
  await createPurchase('PO-2026-001', techDistributors, [
    ['ELEC-MOUSE-WL', 30, 340],
    ['ELEC-KB-USB', 20, 440],
    ['ELEC-HDMI-2M', 40, 115],
  ], 55, 50);
  await receive('PO-2026-001', 50);

  await createPurchase('PO-2026-002', paperHouse, [
    ['STAT-A4-REAM', 100, 215],
    ['STAT-PEN-BLUE', 20, 88],
    ['STAT-NOTE-A5', 150, 33],
  ], 48, 45, 'Back-to-school stock');
  await receive('PO-2026-002', 45);

  await saleAndComplete('INV-2026-001', acme, [['ELEC-MOUSE-WL', 10], ['ELEC-KB-USB', 5]], 44);
  await saleAndComplete('INV-2026-002', brightSchool, [['STAT-A4-REAM', 60], ['STAT-NOTE-A5', 120], ['STAT-PEN-BLUE', 25]], 40);
  await saleAndComplete('INV-2026-003', greenCafe, [['GROC-RICE-BAS', 120], ['GROC-OIL-SUN', 50]], 35);
  await saleAndComplete('INV-2026-004', acme, [['ELEC-HDMI-2M', 50], ['ELEC-PB-10K', 4]], 30);
  await saleAndComplete('INV-2026-005', walkIn, [['APP-TSH-RED-M', 18], ['APP-TSH-RED-L', 12], ['APP-TSH-BLU-M', 20]], 26);
  await adjust('ELEC-HDMI-2M', 2, 'ADJUSTMENT', 'Cycle count: 2 cables found in the returns bay', 22);
  await saleAndComplete('INV-2026-006', cityOffice, [['FURN-CHAIR-ERG', 6], ['FURN-DESK-120', 2]], 20);
  await saleReturn('RET-2026-001', 'INV-2026-005', [['APP-TSH-RED-M', 3]], 18, 'Wrong size ordered');
  await adjust('ELEC-KB-USB', -1, 'DAMAGE', 'Dropped during handling, keys broken', 16);
  await saleAndComplete('INV-2026-007', brightSchool, [['STAT-A4-REAM', 70], ['STAT-NOTE-A5', 30]], 15);

  // Partially received: rice and tea arrived, oil still outstanding and overdue
  await createPurchase('PO-2026-003', freshFoods, [
    ['GROC-RICE-BAS', 300, 82],
    ['GROC-OIL-SUN', 100, 138],
    ['GROC-TEA-500', 48, 205],
  ], 12, 4, 'Monthly grocery restock');

  await saleAndComplete('INV-2026-008', greenCafe, [['GROC-RICE-BAS', 60], ['GROC-OIL-SUN', 35]], 10);

  // Cancelled purchase order
  await createPurchase('PO-2026-005', paperHouse, [['STAT-PEN-BLUE', 50, 92]], 9, 2);
  await prisma.purchase.update({
    where: { purchaseNumber: 'PO-2026-005' },
    data: {
      status: 'CANCELLED',
      cancelledAt: day(7),
      cancelReason: 'Supplier raised the price; ordering elsewhere',
      cancelledById: manager.id,
    },
  });

  await saleReturn('RET-2026-002', 'INV-2026-003', [['GROC-RICE-BAS', 5]], 8, 'Unopened bag returned');
  await receive('PO-2026-003', 6, { 'GROC-RICE-BAS': 150, 'GROC-TEA-500': 48 });

  // Pending purchase order, expected in 5 days
  await createPurchase('PO-2026-004', techDistributors, [
    ['ELEC-PB-10K', 20, 880],
    ['FURN-CHAIR-ERG', 5, 4100],
  ], 4, -5);

  // Cancelled sale
  await createSale('INV-2026-011', cityOffice, [['FURN-DESK-120', 1]], 3);
  await prisma.sale.update({
    where: { invoiceNumber: 'INV-2026-011' },
    data: {
      status: 'CANCELLED',
      cancelledAt: day(2),
      cancelReason: 'Customer postponed the purchase',
      cancelledById: sales.id,
    },
  });

  // Pending sales: stock reserved, not yet dispatched
  await createSale('INV-2026-009', acme, [['ELEC-MOUSE-WL', 8], ['ELEC-KB-USB', 4]], 2);
  await createSale('INV-2026-010', walkIn, [['GROC-TEA-500', 10]], 1, 'Customer collects tomorrow');

  // ---------- Summary ----------
  const mismatched = await prisma.$queryRaw<{ sku: string }[]>`
    SELECT p."sku" FROM "Product" p
    LEFT JOIN "StockMovement" m ON m."productId" = p."id"
    GROUP BY p."id"
    HAVING p."quantity" <> COALESCE(SUM(m."quantity"), 0)
  `;
  if (mismatched.length > 0) {
    throw new Error(`Ledger does not reconcile for: ${mismatched.map((m) => m.sku).join(', ')}`);
  }

  console.log('Demo data loaded. Ledger reconciles with stock on hand.');
  console.log(`Demo logins (password: ${DEMO_PASSWORD}):`);
  for (const user of [admin, manager, sales]) {
    console.log(`  ${user.role.padEnd(18)} ${user.email}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error('Seeding failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
