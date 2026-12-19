# Testing

There are three layers of checks:

1. **Unit tests**: services with a mocked database, to cover business rules quickly.
2. **End-to-end tests**: the real API against a real PostgreSQL database. These include the concurrency tests.
3. **Manual test scenarios**: step-by-step checks in the browser using the demo data. Use them for a review or for the walkthrough video.

## Latest results

| Check | Command | Result |
|---|---|---|
| Backend unit tests | `cd backend && npm test` | **22 suites, 65 tests passed** |
| Backend end-to-end tests | `cd backend && npm run test:e2e` | **2 suites, 26 tests passed** |
| Backend type check | `cd backend && npx tsc --noEmit` | no errors |
| Backend lint | `cd backend && npm run lint` | no warnings |
| Backend build | `cd backend && npm run build` | OK |
| Frontend type check and build | `cd frontend && npm run build` | OK |
| Frontend lint | `cd frontend && npm run lint` | no problems |

## Running the tests

```bash
cd backend
npm test             # unit tests, no database needed
npm run test:e2e     # needs PostgreSQL
```

**The e2e tests never touch your real database.** They use `TEST_DATABASE_URL`, or, if that isn't set, your `DATABASE_URL` with `_test` added to the database name (for example `inventory_management_test`). They refuse to run if that resolves to the same database as `DATABASE_URL`.

Create the test database once:

```sql
CREATE DATABASE inventory_management_test;
```

Before the tests start, the test runner applies all migrations to the test database (`prisma migrate deploy`). Each run uses unique names, SKUs and document numbers, so runs never collide with each other or need a reset.

## End-to-end scenarios (`backend/test/inventory-workflow.e2e-spec.ts`)

The suite logs in through the real API as one user per role and runs a complete business flow in order.

| # | Area | Scenario | Expected |
|---|---|---|---|
| 1 | Products | Create a product with variant, unit, location and opening stock 10 | Saved; unit stored in lower case; one `OPENING` ledger entry (0 → 10) with the user recorded |
| 2 | Products | Negative price; duplicate SKU | `400`; `409` |
| 3 | Purchases | Create a PO for 20 units with an expected date | `PENDING`; 20 shown as **incoming** |
| 4 | Purchases | Receive 5 | `PARTIALLY_RECEIVED`; on hand 15 |
| 5 | Purchases | Receive more than is outstanding | `409`; stock unchanged |
| 6 | **Concurrency** | **5 identical "receive the rest" requests at the same moment** | **Exactly one `200`, four `409`; on hand 30, not 105** |
| 7 | Purchases | Cancel a fully received PO | `409` |
| 8 | Sales | Two pending sales of 10 and one of 6 (30 on hand) | Reserved 26, available 4; a sale of 5 is refused with "Only 4 unit(s)…" |
| 9 | **Concurrency** | **Complete the same sale 5 times at once** | **One `200`; stock drops by 6 once** |
| 10 | **Concurrency** | **Two pending sales of 10 completed at once when only 15 are on hand** | **One succeeds, the other gets `409` and stays `PENDING`; stock 5** |
| 11 | Sales | Cancel a pending sale; cancel a completed sale | Reservation released; `409` (a completed sale needs a return) |
| 12 | **Concurrency** | **8 sales of 3 units created at once for a product with 10 on hand** | **Exactly 3 created, 5 refused; reserved 9, available 1** |
| 13 | Returns | Return part of a completed sale; try to return more than was sold | Stock restored by a `RETURN` movement; `409` |
| 14 | **Concurrency** | **20 parallel −1 adjustments on a product with 7 units** | **Exactly 7 succeed, 13 refused (`400`); stock 0, never negative** |
| 15 | Adjustments | Positive count correction | Stock increases; `ADJUSTMENT` movement with the user |
| 16 | Reports | Product ledger for the whole history | opening + Σ movements = closing = on hand; `balanced: true`; totals per type correct |
| 17 | Reports | Reconciliation | No mismatches |
| 18 | Reports | Valuation | Product value = quantity × cost price |
| 19 | Security | No token | `401` |
| 20 | Security | Sales staff: create PO, adjust stock, view valuation | `403` each |
| 21 | Security | Inventory manager creates a sale; a non-admin lists users | `403` |
| 22 | **Database rules** | `UPDATE` or `DELETE` a ledger row directly in SQL | Rejected by the trigger |
| 23 | **Database rules** | Set a product's stock to −1 directly in SQL | Rejected by the CHECK constraint |

`backend/test/app.e2e-spec.ts` also checks that `/` responds and that `/health` reports the database as up.

**Proof that the concurrency tests catch real bugs.** Scenario 12 was added together with the row lock on sale creation. With the lock temporarily removed, the test failed: 5 of the 8 sales were accepted and 15 units were reserved against 10 on hand. With the lock in place, exactly 3 are accepted.

## Unit tests (highlights)

| Suite | Tests | What it covers |
|---|---|---|
| `inventory/stock-ledger.spec.ts` | 7 | Adds and removes stock with balance before/after and the user; refuses to go below zero and then writes no ledger row; missing or inactive product |
| `inventory/inventory.service.spec.ts` | 11 | Count correction and damage write-off (with their rules); zero, negative-result or unknown-product adjustments; valuation per category and in total; ledger opening/closing and detection of inconsistent stored balances; reconciliation reports mismatches |
| `purchases/purchases.service.spec.ts` | 14 | PO creation (total, user, duplicate product or number, inactive product); full, partial and completing receipts; over-receipt; a line from another PO; cancelling with who and why; cancelling a closed PO |
| `sales/sales.service.spec.ts` | 11 | Pending sale creation with the row lock; refusing stock reserved by other sales; duplicate product; inactive customer; completion (deducts stock, records the user); insufficient stock; a sale already claimed by another request; status rules; cancellation without touching stock |
| `sales/sales-return.service.spec.ts` | 5 | Stock restored through the ledger; no returning more than sold minus earlier returns; only completed sales; a sale item from another sale; the same item twice |
| 17 other suites | 17 | Each controller and service can be constructed with its dependencies |

## Manual test scenarios (with the demo data)

Load the demo data with `npm run db:reset` in `backend/`. Every demo account uses the password `Demo@12345`.

The demo dates are relative to the day you load the data. "Overdue" and "due in 5 days" below assume you test on that day or soon after.

| # | Sign in as | Steps | Expected result |
|---|---|---|---|
| M1 | admin | Open **Dashboard** | Cards for products, low stock, available units and stock value; low-stock list (Blue/M T-shirt out of stock, power bank, chair, desk, oil); expected receipts with **PO-2026-003 overdue**; recent movements |
| M2 | manager | **Inventory**, find *Wireless Mouse* | On hand 60, reserved 8 (pending INV-2026-009), available 52 |
| M3 | manager | **Inventory**, *Sunflower Oil* row | On hand 5, incoming 100 (from PO-2026-003); status Low Stock |
| M4 | manager | Click **Ledger** on *Wireless Mouse* | Opening 0 → OPENING +40 → PURCHASE +30 → SALE −10 → closing 60; every row shows its user; "Balanced" |
| M5 | manager | **Purchases**, PO-2026-003, **Receive**: rice 150, oil 40 | Status stays Partially received; oil now 45 on hand; two PURCHASE movements by the manager |
| M6 | manager | Receive the remaining 60 oil on PO-2026-003 | Status **Received**; the PO is no longer overdue |
| M7 | manager | Try to receive on PO-2026-005 (cancelled) | No receive action; the API would answer `409` |
| M8 | manager | **Purchases**, **New purchase**: 5 × Assam Tea, expected in 3 days | Created as Pending; Inventory shows tea incoming +5 |
| M9 | sales | **Sales**, **New sale** to Acme Traders: 50 × Wireless Mouse | Allowed (52 available); now 2 available |
| M10 | sales | New sale: 5 × Wireless Mouse | Refused: "Only 2 unit(s) of Wireless Mouse (ELEC-MOUSE-WL) are available" |
| M11 | sales | **Complete** INV-2026-009 | Status Completed; mouse and keyboard on hand decrease; SALE movements by Demo Sales Staff |
| M12 | sales | **Cancel** INV-2026-010 with a reason | Status Cancelled with the reason; tea reservation released (available goes up by 10) |
| M13 | sales | **Return** 2 units from INV-2026-001 | Stock goes up by 2; RETURN movement; trying to return more than is left is refused |
| M14 | manager | **Adjust** HDMI Cable: *Write off damaged*, 3, reason | On hand −3; a DAMAGE movement with the reason and the user |
| M15 | manager | Adjust Power Bank: decrease by 10 | Refused: stock can't go below zero |
| M16 | manager | **Reports**, Reconciliation | "All products reconcile with the stock ledger" |
| M17 | manager | **Reports**, Valuation, **Export CSV** | Totals by category and product; the CSV opens in Excel with ₹ values |
| M18 | manager | **Reports**, Stock Movement, Last 30 days | Per-product opening + purchased + sold + returned + adjusted + damaged = closing; "Balanced" |
| M19 | sales | Open `/purchases` and `/users` in the address bar | "You don't have access to this page" |
| M20 | sales | Inventory page | No Add, Edit, Adjust or Delete buttons; the Ledger is viewable |
| M21 | – | Sign in as `inactive@example.com` | Refused |
| M22 | – | **Forgot password** for sales@example.com, then sign in as admin, **Users**, approve with a temporary password | The user signs in with the temporary password and must change it before anything else |
| M23 | any | Narrow the browser to phone width | Hamburger menu; the sidebar slides in; tables scroll sideways |

## Integrity checks you can run in SQL

```sql
-- 1. The ledger cannot be edited (expect an error from the trigger)
UPDATE "StockMovement" SET quantity = 999 WHERE id = 1;

-- 2. Stock cannot go negative (expect a CHECK-constraint error)
UPDATE "Product" SET quantity = -1 WHERE id = 1;

-- 3. On hand matches the ledger for every product (expect no rows)
SELECT p.id, p.sku, p.quantity, COALESCE(SUM(m.quantity), 0) AS ledger
FROM "Product" p LEFT JOIN "StockMovement" m ON m."productId" = p.id
GROUP BY p.id HAVING p.quantity <> COALESCE(SUM(m.quantity), 0);
```
