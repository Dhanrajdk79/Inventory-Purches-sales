# API Reference

Base URL: `http://localhost:3000` locally, or the deployed API URL. All request and response bodies are JSON.

A ready-made Postman collection is in [`postman/`](../postman/). Its login request stores the token for you.

## Conventions

**Authentication.** Every endpoint except `/`, `/health`, `/auth/login` and `/auth/forgot-password` needs the header:

```
Authorization: Bearer <accessToken>
```

**Roles.** The tables below use **A** = Administrator, **M** = Inventory Manager and **S** = Sales Staff.

**Errors** use the NestJS shape:

```json
{ "statusCode": 409, "message": "Only 4 unit(s) of Wireless Mouse (ELEC-MOUSE-WL) are available", "error": "Conflict" }
```

For validation errors, `message` is an array of strings.

| Status | Meaning |
|---|---|
| 400 | Invalid input (validation failed, a business rule was broken by the request itself) |
| 401 | Missing or invalid token, or the account is deactivated |
| 403 | The role is not allowed, or the user must change a temporary password first |
| 404 | Not found, or inactive |
| 409 | Conflict with the current state: insufficient stock, duplicate number, wrong status, or another request got there first |
| 429 | Too many login or forgot-password attempts |

**Money** comes back as decimal strings (for example `"1250.00"`). **Quantities** are integers.

---

## Health

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/` | – | API is running |
| GET | `/health` | – | `{ "status": "ok", "database": "up" }`, or `503` if the database is unreachable |

## Auth

| Method | Path | Roles | Body | Description |
|---|---|---|---|---|
| POST | `/auth/login` | public | `{ email, password }` | Returns `{ accessToken, user }`. Rate-limited to 10/min. |
| POST | `/auth/forgot-password` | public | `{ email }` | Creates a reset request for an administrator to approve. The reply is the same whether or not the email exists. |
| PATCH | `/auth/change-password` | any | `{ currentPassword, newPassword, confirmPassword }` | Changes the password (8–72 characters) and clears the forced-change flag |
| GET | `/auth/profile` | any | – | The signed-in user |

```http
POST /auth/login
{ "email": "manager@example.com", "password": "Demo@12345" }

201 Created
{
  "message": "Login successful",
  "accessToken": "eyJhbGciOi...",
  "user": { "id": 2, "name": "Demo Inventory Manager", "email": "manager@example.com", "role": "INVENTORY_MANAGER", "mustChangePassword": false }
}
```

## Users (Administrator only)

| Method | Path | Body | Description |
|---|---|---|---|
| GET | `/users` | – | All users |
| GET | `/users/:id` | – | One user |
| POST | `/users` | `{ name, email, password, role }` | Create a user |
| PATCH | `/users/:id` | `{ name?, email?, role? }` | Update a user |
| PATCH | `/users/:id/status` | `{ isActive }` | Activate or deactivate a user |
| PATCH | `/users/:id/reset-password` | `{ newPassword }` | Set a temporary password; the user must change it at the next sign-in |
| GET | `/users/password-reset-requests` | – | Reset requests |
| PATCH | `/users/password-reset-requests/:id/approve` | `{ newPassword }` | Approve a request with a temporary password |
| PATCH | `/users/password-reset-requests/:id/reject` | – | Reject a request |

## Categories, Suppliers, Customers

All three work the same way. `DELETE` **deactivates** the record; it is never removed, so history stays intact.

| Method | Path | Roles |
|---|---|---|
| GET | `/categories`, `/categories/:id` | A M S |
| POST · PATCH `/:id` · DELETE `/:id` | `/categories` | A M |
| GET | `/suppliers`, `/suppliers/:id` | A M S |
| POST · PATCH `/:id` · DELETE `/:id` | `/suppliers` | A M |
| GET | `/customers`, `/customers/:id` | A M S |
| POST · PATCH `/:id` · DELETE `/:id` | `/customers` | A S |

Request bodies:

| Resource | Body |
|---|---|
| Category | `{ name, description? }` |
| Supplier | `{ name, contactPerson?, email?, phone?, address? }` |
| Customer | `{ name, email?, phone?, address? }` |

## Products

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/products` | A M S | Active products with their category |
| GET | `/products/:id` | A M S | One product |
| POST | `/products` | A M | Create. Opening stock (`quantity`) is written to the ledger as an `OPENING` movement. |
| PATCH | `/products/:id` | A M | Update details. **Stock cannot be changed here**; use an adjustment. |
| DELETE | `/products/:id` | A M | Deactivate |

```http
POST /products
{
  "name": "Cotton T-Shirt", "sku": "APP-TSH-RED-XL", "variant": "Red / XL",
  "unit": "pcs", "location": "Main Warehouse - Rack C1",
  "price": 499, "costPrice": 260, "quantity": 20, "minStock": 8, "categoryId": 3
}
```

| Field | Rules |
|---|---|
| `name` | 2–100 characters |
| `sku` | Unique, at most 50 characters |
| `price` | Selling price, > 0 (2 decimals) |
| `costPrice` | ≥ 0 (2 decimals) |
| `quantity` | Opening stock, integer ≥ 0 (default 0) |
| `minStock` | Reorder level, integer ≥ 0 (default 5) |
| `unit` | 1–20 letters (default `pcs`; stored in lower case) |
| `variant`, `location` | Optional, at most 100 characters |

## Inventory and reports

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/inventory` | A M S | Every active product with `onHand`, `reserved`, `available`, `incoming`, `unit`, `location`, `variant` |
| GET | `/inventory/low-stock` | A M S | Products at or below their reorder level, with `incoming` and `suggestedReorder` (2 × reorder level − on hand − incoming) |
| GET | `/inventory/movements` | A M S | Ledger entries, newest first. Query: `productId`, `type`, `from`, `to` (dates), `limit` (default 500, max 5000) |
| GET | `/inventory/movements/:id` | A M S | One ledger entry |
| GET | `/inventory/ledger` | A M S | One product's stock card. Query: `productId` (required), `from`, `to` |
| GET | `/inventory/valuation` | A M | Stock value at cost and at selling price: totals, by category, by product |
| GET | `/inventory/reconciliation` | A M | Checks on hand = sum of movements = last running balance, for every product |
| POST | `/inventory/adjustments` | A M | Stock correction or damage write-off |

```http
POST /inventory/adjustments
{ "productId": 5, "quantity": -2, "reason": "Two units broken in transit", "type": "DAMAGE" }
```

`quantity` is signed and cannot be zero. `type` is `ADJUSTMENT` (the default) or `DAMAGE`, which must be negative. If the stock would go below zero, the request is refused with `400`.

```http
GET /inventory/ledger?productId=5&from=2026-12-01&to=2026-12-18

200 OK
{
  "product": { "id": 5, "name": "Wireless Mouse", "sku": "ELEC-MOUSE-WL", "unit": "pcs", ... },
  "openingBalance": 32,
  "totals": { "SALE": -9, "PURCHASE": 20, "RETURN": 1 },
  "netChange": 12,
  "closingBalance": 44,
  "balanced": true,
  "movements": [
    { "id": 81, "type": "SALE", "quantity": -3, "balanceBefore": 32, "balanceAfter": 29,
      "reference": "INV-2026-004", "createdBy": { "id": 3, "name": "Demo Sales Staff" }, "createdAt": "..." }
  ]
}
```

## Purchases (Administrator and Inventory Manager)

| Method | Path | Body | Description |
|---|---|---|---|
| GET | `/purchases` | – | All purchase orders with supplier, lines, received quantities and users |
| GET | `/purchases/:id` | – | One purchase order |
| POST | `/purchases` | see below | Create a purchase order (status `PENDING`; stock does not change yet) |
| PATCH | `/purchases/:id/receive` | `{ items?: [{ purchaseItemId, quantity }], notes? }` | Receive goods. Leave out `items` to receive everything still outstanding. |
| PATCH | `/purchases/:id/cancel` | `{ reason }` | Cancel a pending order, or close a partially received one short |

```http
POST /purchases
{
  "purchaseNumber": "PO-2026-010", "supplierId": 1, "expectedDate": "2026-12-24",
  "items": [
    { "productId": 5, "quantity": 20, "purchasePrice": 380 },
    { "productId": 7, "quantity": 10, "purchasePrice": 95 }
  ]
}
```

```http
PATCH /purchases/12/receive
{ "items": [ { "purchaseItemId": 31, "quantity": 12 } ], "notes": "First delivery" }
```

How a receipt works:

- Each received quantity creates a `PURCHASE` ledger movement and updates `receivedQuantity`.
- The status becomes `PARTIALLY_RECEIVED` or `RECEIVED`.
- Receiving more than is outstanding on a line, or receiving on a cancelled or fully received order, returns `409`.
- Listing the same line twice returns `400`.

## Sales and returns

| Method | Path | Roles | Body | Description |
|---|---|---|---|---|
| GET | `/sales` | A M S | – | All sales |
| GET | `/sales/:id` | A M S | – | One sale |
| POST | `/sales` | A S | `{ invoiceNumber, customerId, notes?, items: [{ productId, quantity, sellingPrice }] }` | Create a **pending** sale. This reserves stock and is refused with `409` if more than the available quantity is requested. |
| PATCH | `/sales/:id/complete` | A S | – | Dispatch: creates `SALE` movements and reduces on-hand stock |
| PATCH | `/sales/:id/cancel` | A S | `{ reason }` | Cancel a pending sale and release its reservation |
| GET | `/sales/returns` | A M S | – | All returns |
| GET | `/sales/returns/:id` | A M S | – | One return |
| POST | `/sales/returns` | A S | `{ returnNumber, saleId, notes?, items: [{ saleItemId, quantity }] }` | Return items from a completed sale. Creates `RETURN` movements; you cannot return more than was sold minus earlier returns. |

## Typical flows

**Buy stock**
1. `POST /purchases`
2. `PATCH /purchases/:id/receive`, once or several times
3. The ledger now shows `PURCHASE` movements, and on-hand stock has increased.

**Sell**
1. `POST /sales` reserves the stock.
2. `PATCH /sales/:id/complete` dispatches it (`SALE` movements). Or use `PATCH /sales/:id/cancel` to release the reservation.

**Return**
- `POST /sales/returns` adds `RETURN` movements and increases on-hand stock.

**Check**
- `GET /inventory/reconciliation` should report `"reconciled": true`.
