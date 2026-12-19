-- ============================================================
-- Ledger backfill and database-level integrity rules.
--
-- Runs after "add_ledger_partial_receipts_and_audit", which added the
-- new enum values and columns (Postgres needs those committed first).
-- ============================================================

-- 1. Purchases already received before partial receipts existed:
--    every line counts as fully received.
UPDATE "PurchaseItem" pi
SET "receivedQuantity" = pi."quantity"
FROM "Purchase" p
WHERE pi."purchaseId" = p."id"
  AND p."status" = 'RECEIVED';

UPDATE "Purchase"
SET "receivedAt" = "updatedAt"
WHERE "status" = 'RECEIVED' AND "receivedAt" IS NULL;

UPDATE "Sale"
SET "completedAt" = "updatedAt"
WHERE "status" = 'COMPLETED' AND "completedAt" IS NULL;

-- 2. Opening stock used to be stored as an ADJUSTMENT with an
--    "OPENING-<sku>" reference; give it its own movement type.
UPDATE "StockMovement"
SET "type" = 'OPENING'
WHERE "type" = 'ADJUSTMENT' AND "reference" LIKE 'OPENING-%';

-- 3. Products whose stock was set before every change was recorded:
--    add one OPENING movement for the difference, dated before their
--    first movement, so the ledger adds up to the stock on hand.
INSERT INTO "StockMovement"
  ("type", "quantity", "reference", "notes", "productId", "createdAt")
SELECT
  'OPENING',
  p."quantity" - COALESCE(m.total, 0),
  'OPENING-' || p."sku",
  'Opening balance added when the stock ledger was introduced',
  p."id",
  LEAST(p."createdAt", COALESCE(m.first_at - INTERVAL '1 second', p."createdAt"))
FROM "Product" p
LEFT JOIN (
  SELECT "productId", SUM("quantity") AS total, MIN("createdAt") AS first_at
  FROM "StockMovement"
  GROUP BY "productId"
) m ON m."productId" = p."id"
WHERE p."quantity" <> COALESCE(m.total, 0);

-- 4. Running balances for every existing movement.
WITH running AS (
  SELECT
    "id",
    SUM("quantity") OVER (
      PARTITION BY "productId"
      ORDER BY "createdAt", "id"
    ) AS after
  FROM "StockMovement"
)
UPDATE "StockMovement" sm
SET "balanceAfter" = running.after,
    "balanceBefore" = running.after - sm."quantity"
FROM running
WHERE running."id" = sm."id";

-- 5. Integrity rules enforced by the database itself.
ALTER TABLE "Product"
  ADD CONSTRAINT "Product_quantity_non_negative" CHECK ("quantity" >= 0),
  ADD CONSTRAINT "Product_minStock_non_negative" CHECK ("minStock" >= 0);

ALTER TABLE "PurchaseItem"
  ADD CONSTRAINT "PurchaseItem_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "PurchaseItem_received_within_ordered"
    CHECK ("receivedQuantity" >= 0 AND "receivedQuantity" <= "quantity");

ALTER TABLE "SaleItem"
  ADD CONSTRAINT "SaleItem_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "SaleReturnItem"
  ADD CONSTRAINT "SaleReturnItem_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_quantity_non_zero" CHECK ("quantity" <> 0),
  ADD CONSTRAINT "StockMovement_balance_consistent"
    CHECK ("balanceAfter" = "balanceBefore" + "quantity");

-- 6. The stock ledger is append-only: movements can be added, never
--    edited or deleted. Mistakes are fixed with a new ADJUSTMENT.
CREATE OR REPLACE FUNCTION stock_movement_is_immutable()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Stock movements cannot be changed or deleted; record a correcting adjustment instead'
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "StockMovement_no_update_or_delete"
BEFORE UPDATE OR DELETE ON "StockMovement"
FOR EACH ROW EXECUTE FUNCTION stock_movement_is_immutable();
