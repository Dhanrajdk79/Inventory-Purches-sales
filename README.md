# StockMaster: Inventory, Purchase & Sales Management

A web application for a small business to manage products, stock, purchase orders and sales. Every stock change goes into an append-only **stock ledger**, which records who made the change and the balance before and after it. Stock can never go negative, even when several people work at the same time, and every report can be checked against the ledger.

> Dynamite Webtech internship, **Project 05: Inventory, Purchase & Sales Management**.

| | |
|---|---|
| **Live app** | https://dhanrajdk79.github.io/Inventory-Purches-sales/ (GitHub Pages) |
| **API** | https://stockmaster-api-ynju.onrender.com (Render; health check: [`/health`](https://stockmaster-api-ynju.onrender.com/health)). The free plan sleeps when idle, so the first request can take up to a minute. |
| **Walkthrough video** | _add link_ |
| **Demo logins** | see [Demo accounts](#demo-accounts) |

---

## Contents

- [Features](#features)
- [How the requirements are met](#how-the-requirements-are-met)
- [Tech stack](#tech-stack)
- [Quick start (local)](#quick-start-local)
- [Demo accounts](#demo-accounts)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Known limitations](#known-limitations)

---

## Features

**Products and stock**
- Products with SKU, category, **unit** (pcs, kg, box, litre…), **variant** (for example "Red / M"; each variant is its own SKU), **warehouse/location**, cost and selling price, and a **reorder level**.
- Opening stock is recorded as the first ledger entry when a product is created.
- Live stock per product:
  - **On hand**: physically in stock.
  - **Reserved**: on pending sales.
  - **Available**: on hand − reserved; this is what can still be sold.
  - **Incoming**: ordered from suppliers but not yet received.
- Stock adjustments (count corrections) and **damage write-offs**, each with a reason.
- **Product ledger** (stock card): opening balance, every movement with its running balance and user, closing balance, and an integrity check.

**Purchases**
- Purchase orders with supplier, lines, prices and an **expected delivery date**.
- **Partial and full goods receipt**: receive any part of each line, as many times as needed. Status moves from Pending → Partially received → Received.
- Overdue orders are highlighted. Open orders can be cancelled, or closed short, with a reason.

**Sales**
- Sales (invoices) to customers. Creating a sale **reserves** stock, completing it **dispatches** the stock, and cancelling it **releases** the reservation.
- The system refuses to sell more than is available.
- **Sales returns** against completed sales put the stock back. You cannot return more than was sold.

**Reports**: sales, purchases, stock movement, low stock (with suggested reorder quantities), **stock valuation** and **ledger reconciliation**. Every table exports to CSV.

**Users and security**
- Three roles: **Administrator**, **Inventory Manager** and **Sales Staff**. The API and the screens enforce the same rules.
- JWT login, rate-limited login and forgot-password endpoints, an admin-approved password reset with a forced password change, and user deactivation.

**Usability**: the layout is responsive, with an off-canvas menu on phones. Every action has clear error messages, and lists have filters and search.

## How the requirements are met

| Requirement (Project 05) | Where |
|---|---|
| Products with units, variants, warehouse/location, reorder thresholds | `Product.unit / variant / location / minStock`; Products and Inventory pages |
| Purchases with expected receipts | `Purchase.expectedDate`; open and overdue orders on Purchases, Dashboard and the Purchases report |
| Partial and full goods receipt | `PATCH /purchases/:id/receive` with per-line quantities; `PurchaseItem.receivedQuantity` |
| Every movement records the responsible user | `StockMovement.createdById`, plus `createdBy`, `completedBy` and `cancelledBy` on purchases, sales and returns |
| Auditable, immutable ledger with opening balance | `StockMovement` rows store `balanceBefore`/`balanceAfter`; a database trigger blocks UPDATE and DELETE; an `OPENING` movement for each product |
| On-hand vs available stock, no negative stock | `GET /inventory` returns onHand / reserved / available / incoming; an atomic conditional update plus a `CHECK (quantity >= 0)` constraint |
| Low-stock, valuation, movement, purchases and sales reports | Reports page tabs; `GET /inventory/low-stock`, `/valuation`, `/movements`, `/ledger` |
| Concurrency safety | Row locks, conditional updates and status claims. Covered by e2e tests that fire concurrent requests (see [docs/TESTING.md](docs/TESTING.md)) |
| Reports reconcile to the ledger | `GET /inventory/reconciliation` and the Reconciliation tab: on hand = sum of movements = last running balance, for every product |

The design is explained in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Axios, lucide-react |
| Backend | NestJS, TypeScript, Prisma ORM, class-validator, Passport JWT, @nestjs/throttler |
| Database | PostgreSQL (14 or newer; developed on 17) |
| Tests | Jest (unit tests, and end-to-end tests against a real PostgreSQL test database), Supertest |
| Hosting | GitHub Pages (frontend, via GitHub Actions), Render (API, `render.yaml`), Neon (PostgreSQL) |

## Quick start (local)

**Prerequisites:** Node.js 22.12 or newer, npm, and PostgreSQL running locally.

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env          # then edit DATABASE_URL and JWT_SECRET
npm run db:reset              # creates the tables and loads the demo data (wipes that database!)
npm run start:dev             # API on http://localhost:3000

# 2. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env.local    # VITE_API_URL=http://localhost:3000
npm run dev                   # app on http://localhost:5173
```

Open http://localhost:5173 and sign in with one of the demo accounts.

> `npm run db:reset` drops and recreates everything in the database named in `DATABASE_URL`. To keep existing data, run `npm run db:migrate` instead. You can also start from an empty database with only an administrator: `npm run db:create-admin`.

## Demo accounts

Created by the demo seed (`npm run db:seed` or `npm run db:reset`). All of them use the password **`Demo@12345`**, which you can change with `DEMO_PASSWORD`.

| Role | Email | Can do |
|---|---|---|
| Administrator | `admin@example.com` | Everything, including users and password resets |
| Inventory Manager | `manager@example.com` | Products, stock, suppliers, purchases, valuation and reconciliation |
| Sales Staff | `sales@example.com` | Customers, sales and returns; can view stock |
| _(inactive)_ | `inactive@example.com` | Cannot sign in; shows that deactivation works |

The demo data covers about 60 days of activity:

- 15 products in 5 categories, including T-shirt variants and units such as pcs, ream, box, kg and litre.
- 4 suppliers and 5 customers.
- Purchase orders in every state: received, partially received and overdue, pending, and cancelled.
- Completed, pending and cancelled sales.
- Two returns, a stock-count correction and a damage write-off.

All names and contact details are fictitious.

## Environment variables

**Backend (`backend/.env`, see `backend/.env.example`)**

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `JWT_SECRET` | yes | Secret used to sign login tokens; use a long random value |
| `PORT` | no | API port (default `3000`) |
| `CORS_ORIGIN` | no | Allowed frontend origins, comma-separated (default `http://localhost:5173`) |
| `DEMO_PASSWORD` | no | Password for the seeded demo users (default `Demo@12345`) |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | only for `db:create-admin` | The first administrator on an empty database |
| `TEST_DATABASE_URL` | no | Database used by e2e tests (default: `DATABASE_URL` + `_test`) |

**Frontend (`frontend/.env.local`, see `frontend/.env.example`)**

| Variable | Description |
|---|---|
| `VITE_API_URL` | Base URL of the API (default `http://localhost:3000`). For GitHub Pages it is set as a repository **variable**; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| `BASE_PATH` | Folder the app is served from (default `/`). The Pages workflow sets it to `/<repo>/` |

## Scripts

**Backend** (`cd backend`)

| Command | What it does |
|---|---|
| `npm run start:dev` | Start the API with auto-reload |
| `npm run build` / `npm run start:prod` | Build, then run the compiled API |
| `npm run db:migrate` | Apply migrations (safe for production) |
| `npm run db:seed` | Load the demo data into an **empty** database |
| `npm run db:reset` | **Wipe** the database, apply migrations and load the demo data |
| `npm run db:create-admin` | Create one administrator from the `ADMIN_*` variables |
| `npm test` | Unit tests |
| `npm run test:e2e` | End-to-end tests against the separate test database |
| `npm run lint` | Lint (oxlint) |

**Frontend** (`cd frontend`)

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and build for production (`dist/`) |
| `npm run lint` | Lint (ESLint) |
| `npm run preview` | Serve the production build locally |

## Project structure

```
backend/
  prisma/
    schema.prisma            database schema
    migrations/              SQL migrations, including integrity rules and triggers
    seed.ts                  demo data
    create-admin.ts          first administrator for a clean install
  src/
    inventory/               stock-ledger.ts (the only place stock changes), reports
    purchases/ sales/        orders, goods receipt, sales, returns
    products/ categories/ suppliers/ customers/ users/ auth/
  test/                      end-to-end tests (real database)
frontend/
  src/
    pages/                   one folder per screen (inventory, purchases, sales, reports...)
    components/              layout (sidebar) and shared UI (modal, dialogs)
    context/ routes/ utils/  login state, route guards, formatting and error helpers
docs/                        architecture, API, testing, deployment, user guide
.github/workflows/           GitHub Pages deploy of the frontend
render.yaml                  Render Blueprint for the API
postman/                     Postman collection for the API
```

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, data model (ER diagram), stock ledger, concurrency, integrity rules, roles |
| [docs/API.md](docs/API.md) | Every endpoint, with roles, parameters and examples |
| [docs/TESTING.md](docs/TESTING.md) | How to run the tests, test scenarios and results |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Deploying to Neon (database), Render (API) and GitHub Pages (frontend) |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Using the app, role by role, with a walkthrough script |
| [postman/](postman/) | Postman collection with an automatic login |

## Known limitations

- **Payments** are not part of this project. The `Payment` table exists in the schema but is not used by the API or the screens.
- Stock is valued at the **current cost price** (quantity × cost). FIFO and weighted-average costing are not implemented.
- A product has one stock location. Moving stock between warehouses is not supported; you would need one SKU per location.
- Sending password-reset emails is not supported. The administrator approves a reset request and gives the user a temporary password, which the user must change at the next sign-in.
