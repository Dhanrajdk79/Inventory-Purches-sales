# StockMaster API (backend)

The NestJS + Prisma + PostgreSQL API for StockMaster. The project overview, setup and demo logins are in the [main README](../README.md).

```bash
npm install
cp .env.example .env        # set DATABASE_URL and JWT_SECRET
npm run db:reset            # migrate + demo data (wipes the database in DATABASE_URL)
npm run start:dev           # http://localhost:3000
```

| Command | Purpose |
|---|---|
| `npm run start:dev` | Run with auto-reload |
| `npm run build` / `npm run start:prod` | Production build and run |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:seed` / `npm run db:reset` | Load demo data / wipe and reload |
| `npm run db:create-admin` | One admin from `ADMIN_*` env vars |
| `npm test` / `npm run test:e2e` | Unit tests / end-to-end tests (uses the `<db>_test` database) |
| `npm run lint` | oxlint |

Where to look:

- `src/inventory/stock-ledger.ts`: the **only** code that changes stock. It does an atomic guarded update and writes a ledger row with the balance and the user.
- `prisma/migrations/*_ledger_backfill_and_integrity_rules`: CHECK constraints and the trigger that makes the ledger immutable.
- `test/inventory-workflow.e2e-spec.ts`: the full workflow, including the concurrency tests.

More documentation:

- [Architecture](../docs/ARCHITECTURE.md)
- [API reference](../docs/API.md)
- [Testing](../docs/TESTING.md)
- [Deployment](../docs/DEPLOYMENT.md)
