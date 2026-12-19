# Architecture

This document explains how the system is built and why: the components, the data model, how stock is tracked, and how correctness is kept when many people use the system at once.

## 1. Components

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| FE[React SPA<br/>Vite build on GitHub Pages]
    FE -->|REST + JWT| API[NestJS API<br/>Render]
    API -->|Prisma| DB[(PostgreSQL<br/>Neon)]
```

| Part | Responsibility |
|---|---|
| **Frontend** (`frontend/`) | React single-page app. It shows the screens allowed for the signed-in role and calls the API with the JWT. It holds no business rules that the API doesn't also enforce. |
| **API** (`backend/src`) | NestJS modules, one per area: `auth`, `users`, `categories`, `products`, `suppliers`, `customers`, `purchases`, `sales` (with returns) and `inventory` (stock, ledger and reports). Requests are validated by DTOs (`class-validator`), and guards check the JWT, a forced password change and the role. |
| **Database** | PostgreSQL. The schema and migrations are managed by Prisma. Integrity rules that must never be broken (no negative stock, immutable ledger) are enforced **in the database** as CHECK constraints and a trigger, not only in code. |

### Request pipeline

```
HTTP request
  → ThrottlerGuard (login / forgot-password only: 10 requests/min/IP)
  → JwtAuthGuard          is the token valid and is the user active?
  → PasswordChangeGuard   a user with a temporary password may only change it
  → RolesGuard            is the user's role allowed on this route?
  → ValidationPipe        DTO validation; unknown fields are stripped
  → Controller → Service → Prisma (transaction where needed)
```

## 2. Data model

```mermaid
erDiagram
    User ||--o{ PasswordResetRequest : requests
    User ||--o{ StockMovement : "made by"
    User ||--o{ Purchase : "created / cancelled by"
    User ||--o{ Sale : "created / completed / cancelled by"
    User ||--o{ SaleReturn : "created by"

    Category ||--o{ Product : contains
    Product ||--o{ StockMovement : "ledger of"
    Product ||--o{ PurchaseItem : ""
    Product ||--o{ SaleItem : ""
    Product ||--o{ SaleReturnItem : ""

    Supplier ||--o{ Purchase : supplies
    Purchase ||--|{ PurchaseItem : lines

    Customer ||--o{ Sale : buys
    Sale ||--|{ SaleItem : lines
    Sale ||--o{ SaleReturn : "returned via"
    SaleReturn ||--|{ SaleReturnItem : lines
    SaleItem ||--o{ SaleReturnItem : "returned from"

    Product {
        string sku UK
        string name
        string variant "e.g. Red / M"
        string unit "pcs, kg, box..."
        string location "warehouse / rack"
        decimal costPrice
        decimal price
        int quantity "on hand, >= 0"
        int minStock "reorder level"
        bool isActive
    }
    StockMovement {
        enum type "OPENING PURCHASE SALE RETURN ADJUSTMENT DAMAGE"
        int quantity "signed change, never 0"
        int balanceBefore
        int balanceAfter
        string reference "PO / invoice / return no."
        string notes
        int createdById
        datetime createdAt
    }
    Purchase {
        string purchaseNumber UK
        enum status "PENDING PARTIALLY_RECEIVED RECEIVED CANCELLED"
        date purchaseDate
        date expectedDate
        datetime receivedAt
    }
    PurchaseItem {
        int quantity "ordered"
        int receivedQuantity "0..quantity"
        decimal purchasePrice
    }
    Sale {
        string invoiceNumber UK
        enum status "PENDING COMPLETED CANCELLED"
        datetime completedAt
    }
```

The full schema is in [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma). Records are never hard-deleted when other records refer to them. Products, categories, suppliers, customers and users are **deactivated** (`isActive = false`) instead, so the history stays complete.

> The `Payment` table exists in the schema but is not used. Payments are outside the scope of this project.

## 3. Stock model

### 3.1 The ledger

Every change to stock is a row in `StockMovement`. **There is exactly one function that changes stock:** `recordStockMovement()` in [`backend/src/inventory/stock-ledger.ts`](../backend/src/inventory/stock-ledger.ts). Goods receipt, sale completion, returns, adjustments, damage write-offs, opening stock and the seed script all call it inside their own database transaction.

In one transaction it does two things:

1. It updates the product with a single guarded statement:
   ```sql
   UPDATE "Product"
   SET "quantity" = "quantity" + $change
   WHERE "id" = $productId
     AND "quantity" + $change >= 0      -- never below zero
   RETURNING "quantity"
   ```
   If no row comes back, the change would make stock negative. The request is then refused with `409 Insufficient stock for <name> (<sku>): X on hand, Y needed`, and the whole transaction rolls back.
2. It writes the ledger row with the **signed change**, the **balance before and after**, a **reference** (PO, invoice or return number), the **reason**, and the **user who made the change**.

| Movement type | Created by | Sign |
|---|---|---|
| `OPENING` | Creating a product with initial stock (and the migration that created opening balances for existing data) | + |
| `PURCHASE` | Receiving goods on a purchase order | + |
| `SALE` | Completing (dispatching) a sale | − |
| `RETURN` | A sales return | + |
| `ADJUSTMENT` | Stock-count corrections | ± |
| `DAMAGE` | Damage or expiry write-off | − |

### 3.2 Immutability

The ledger is append-only, and the database enforces this:

- Trigger `StockMovement_no_update_or_delete` rejects every `UPDATE` and `DELETE` on `StockMovement` with the message *"Stock movements cannot be changed or deleted; record a correcting adjustment instead."*
- CHECK constraints:

| Constraint | Rule |
|---|---|
| `Product_quantity_non_negative` | `quantity >= 0` |
| `Product_minStock_non_negative` | `minStock >= 0` |
| `PurchaseItem_quantity_positive` | `quantity > 0` |
| `PurchaseItem_received_within_ordered` | `0 <= receivedQuantity <= quantity` |
| `SaleItem_quantity_positive`, `SaleReturnItem_quantity_positive` | `quantity > 0` |
| `StockMovement_quantity_non_zero` | `quantity <> 0` |
| `StockMovement_balance_consistent` | `balanceAfter = balanceBefore + quantity` |

These rules hold even if someone bypasses the API and writes to the database directly. The e2e tests check this.

### 3.3 On hand, reserved, available, incoming

| Figure | Definition | Where it comes from |
|---|---|---|
| **On hand** | Physically in stock | `Product.quantity`, which always equals the ledger balance |
| **Reserved** | Promised to customers but not dispatched | Sum of `SaleItem.quantity` on sales with status `PENDING` |
| **Available** | What can still be sold | On hand − reserved |
| **Incoming** | Ordered but not yet received | Sum of `quantity − receivedQuantity` on purchases that are `PENDING` or `PARTIALLY_RECEIVED` |

Lifecycle of a sale:

```mermaid
stateDiagram-v2
    [*] --> PENDING: create (reserves stock; refused if not available)
    PENDING --> COMPLETED: complete (SALE movement, on hand decreases)
    PENDING --> CANCELLED: cancel with reason (reservation released)
    COMPLETED --> COMPLETED: return (RETURN movement, on hand increases)
```

Lifecycle of a purchase order:

```mermaid
stateDiagram-v2
    [*] --> PENDING: create (shows as incoming)
    PENDING --> PARTIALLY_RECEIVED: receive some lines / quantities
    PARTIALLY_RECEIVED --> PARTIALLY_RECEIVED: receive more
    PENDING --> RECEIVED: receive everything
    PARTIALLY_RECEIVED --> RECEIVED: receive the rest
    PENDING --> CANCELLED: cancel with reason
    PARTIALLY_RECEIVED --> CANCELLED: close short with reason (received stock stays)
```

### 3.4 Reports reconcile to the ledger

Because the ledger stores running balances, every report can be checked against it:

- **Product ledger** (`GET /inventory/ledger`): opening balance (the balance before the period) + the movements in the period = closing balance. The response also includes a `balanced` flag, which is true when the computed closing balance equals the stored running balance of the last movement.
- **Reconciliation** (`GET /inventory/reconciliation`): for every product it checks that **on hand = sum of all movements = balance after the latest movement**. Any product that doesn't match is listed with the difference.
- **Valuation** uses on hand × current cost price, and on hand is exactly the ledger balance.
- **Stock movement report**: per product, opening + purchased + sold + returned + adjusted + damaged = closing.

When the ledger migration ran on existing data, three products had stock that didn't match their movement history. The migration added an `OPENING` entry for the difference, so the ledger now explains every unit. From that point on, reconciliation has reported no differences.

## 4. Concurrency

Many users can act on the same product or document at the same moment. Each operation is protected as follows. PostgreSQL runs at its default `READ COMMITTED` isolation level unless the table says otherwise.

| Operation | Risk | Protection |
|---|---|---|
| Any stock change | Two transactions both read 5 and both write 5−3, which loses an update or goes negative | The guarded `UPDATE … WHERE quantity + change >= 0 RETURNING` is atomic and row-locks the product until commit. Concurrent changes to the same product queue behind each other. |
| Create sale (reserve) | Two sales both see "4 available" and both reserve 4 | The transaction locks the product rows (`SELECT … FOR UPDATE`, in id order to avoid deadlocks) before reading reservations and inserting the sale |
| Complete sale | A double click or retry dispatches the same sale twice | A status claim: `UPDATE Sale SET status = 'COMPLETED' WHERE id = ? AND status = 'PENDING'`. Only one request matches; the others get `409`. If any line has insufficient stock, the whole transaction, claim included, rolls back and the sale stays `PENDING`. |
| Cancel sale or purchase | Cancelling while another user completes or receives | The same status claim, which only matches from the allowed states |
| Receive goods | Two receipts on the same PO both receive the outstanding quantity | `SELECT … FROM "Purchase" WHERE id = ? FOR UPDATE` serialises receipts on one PO. Quantities are checked against `quantity − receivedQuantity` after the lock is taken. |
| Sales return | Two returns on the same sale both return the remaining quantity | Runs at `SERIALIZABLE` isolation; one of two conflicting returns fails |
| Duplicate document numbers | Two requests with the same invoice or PO number | Unique index; the error is reported as `409` |

All of these are tested against a real PostgreSQL database by firing requests in parallel. See [TESTING.md](TESTING.md):

- 5 parallel receipts of the same PO;
- 5 parallel completions of one sale;
- 2 competing sales for stock that only fits one;
- 8 parallel sale creations for 10 units;
- 20 parallel −1 adjustments on 7 units.

## 5. Roles and permissions

Roles are checked by the API (`@Roles` and `RolesGuard`). The frontend hides what a role can't do and shows an "access denied" page on routes the role can't open.

| Area | Administrator | Inventory Manager | Sales Staff |
|---|:-:|:-:|:-:|
| View products, stock, categories, suppliers, customers | ✓ | ✓ | ✓ |
| Create or edit products, categories, suppliers | ✓ | ✓ | – |
| Stock adjustments and damage write-offs | ✓ | ✓ | – |
| Purchase orders and goods receipt | ✓ | ✓ | – |
| Create or edit customers | ✓ | – | ✓ |
| Create, complete or cancel sales; returns | ✓ | – | ✓ |
| View sales and returns | ✓ | ✓ | ✓ |
| Stock movement, ledger and low-stock reports | ✓ | ✓ | ✓ |
| Valuation and reconciliation reports | ✓ | ✓ | – |
| Users and password-reset approvals | ✓ | – | – |

## 6. Security

- Passwords are hashed with bcrypt and never returned by the API.
- Logins use JWTs that expire after one day. Requests from deactivated users are refused.
- Login and forgot-password are rate-limited to 10 requests per minute per client, against password guessing.
- Password reset needs no email. The user submits a request, an administrator approves it with a temporary password, and the user must change that password before doing anything else (`PasswordChangeGuard`).
- Input is validated with DTOs; unknown fields are dropped.
- CORS is restricted to the configured frontend origins (`CORS_ORIGIN`).
- Secrets come only from environment variables. `.env` files are git-ignored, and `.env.example` documents them.
- `GET /health` checks the database connection, for uptime monitoring and the hosting platform's health checks.

## 7. Migrations

| Migration | What it adds |
|---|---|
| `20261215064440` … `20261217071348` | Users, categories, products, suppliers, customers, purchases, sales, stock movements, payments, returns, password-reset requests |
| `20261218120301_add_ledger_partial_receipts_and_audit` | Unit, variant and location on products; expected date and received quantity on purchases; "who did it" columns; running balances on movements; `PARTIALLY_RECEIVED` and `OPENING` |
| `20261218120302_ledger_backfill_and_integrity_rules` | Backfills received quantities, completion dates, opening balances and running balances for existing data; adds the CHECK constraints and the immutability trigger |

Apply migrations with `npm run db:migrate` (`prisma migrate deploy`), which is safe to run on every deploy.
