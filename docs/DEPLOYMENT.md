# Deployment

The recommended setup uses three free-tier services:

| Part | Service | Why |
|---|---|---|
| Database | [Neon](https://neon.tech) (PostgreSQL) | Managed PostgreSQL with a free tier and automatic backups |
| API | [Render](https://render.com) (Web Service, Node) | Builds and runs the NestJS app from the Git repository |
| Frontend | [Vercel](https://vercel.com) | Static hosting for the Vite build, with automatic HTTPS |

Any PostgreSQL host and any Node host will work. The app only needs the environment variables listed below. Railway, Fly.io or a VPS work the same way.

**Order:** database → API → frontend → set `CORS_ORIGIN` on the API → load the data.

---

## 1. Database (Neon)

1. Create a project in Neon (PostgreSQL 16 or 17). Choose a region close to where the API will run.
2. Copy the **connection string**, either the *direct* one or the *pooled* one with `?sslmode=require`. It looks like:
   ```
   postgresql://USER:PASSWORD@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require
   ```
3. Keep it secret. It becomes `DATABASE_URL` on the API.

## 2. API (Render)

1. Push the repository to GitHub without any `.env` files; they are git-ignored.
2. In Render, create a **New → Web Service** from the repository:

   | Setting | Value |
   |---|---|
   | Root directory | `backend` |
   | Runtime | Node |
   | Build command | `npm ci --include=dev && npx prisma generate && npm run build` |
   | Start command | `npx prisma migrate deploy && npm run start:prod` |
   | Health check path | `/health` |

   The start command applies any new migrations before the API starts. `migrate deploy` only applies migrations that haven't run yet and never drops data, so it is safe on every deploy.

3. **Environment variables:**

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | The Neon connection string |
   | `JWT_SECRET` | A long random string: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
   | `CORS_ORIGIN` | Fill in after step 3, for example `https://stockmaster.vercel.app` |
   | `NODE_VERSION` | `22` (or newer) |

   Render sets `PORT` itself.

4. Deploy, then open `https://<your-api>.onrender.com/health`. It should return `{"status":"ok","database":"up"}`.

> **Free plan note:** a free Render service sleeps after about 15 minutes without traffic. The first request after that takes up to a minute. Before a demo or review, open `/health` once to wake it.

## 3. Frontend (Vercel)

1. In Vercel, **Add New → Project** and import the same repository:

   | Setting | Value |
   |---|---|
   | Root directory | `frontend` |
   | Framework preset | Vite |
   | Build command | `npm run build` (default) |
   | Output directory | `dist` (default) |

2. **Environment variable:** `VITE_API_URL` = `https://<your-api>.onrender.com` (no trailing slash).
3. Deploy.

`frontend/vercel.json` sends every path to `index.html`, so refreshing a page like `/inventory` works.

## 4. Connect them

1. On Render, set `CORS_ORIGIN` to the Vercel URL. Separate several URLs with commas, for example to include preview deployments. Render redeploys automatically.
2. Open the Vercel URL and sign in.

## 5. Load data

Choose **one**.

**A. Demo data (for review and the walkthrough video).** Run this from your own machine, pointing at the production database:

```bash
cd backend
# PowerShell:  $env:DATABASE_URL="postgresql://...neon..."; npm run db:seed
DATABASE_URL="postgresql://...neon..." npm run db:seed
```

The seed refuses to run if the database already has users, so it can't overwrite real data. It creates the demo accounts listed in the README; all of them use the password `Demo@12345`, or your `DEMO_PASSWORD`.

**B. A clean start with only an administrator:**

```bash
DATABASE_URL="postgresql://...neon..." ADMIN_NAME="Owner" ADMIN_EMAIL="owner@company.com" ADMIN_PASSWORD="<strong password>" npm run db:create-admin
```

Then sign in and create the other users, categories, products and so on in the app.

## 6. After deployment checklist

- [ ] `GET /health` returns `ok` and `database: up`
- [ ] Login works for each demo role
- [ ] Refreshing a deep link (for example `/reports?tab=valuation`) loads the page, not a 404
- [ ] **Reports → Reconciliation** shows "All products reconcile"
- [ ] The browser console shows no CORS errors. If it does, check `CORS_ORIGIN`: exact URL, `https`, no trailing slash
- [ ] Add the live URLs to the top of `README.md`

## Updating

Push to the main branch. Render and Vercel rebuild automatically, and new migrations are applied when the API starts.

To create a new migration during development:

```bash
cd backend
npm run db:migrate:dev -- --name describe_the_change
```

Commit the generated `prisma/migrations/...` folder.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| The frontend shows "Cannot reach the server" | `VITE_API_URL` is wrong or the API is asleep or crashed. Open `/health`. Note that a change to `VITE_API_URL` needs a **redeploy** of the frontend, because it is built into the bundle. |
| CORS error in the console | `CORS_ORIGIN` doesn't exactly match the frontend URL |
| The API crashes with `JWT_SECRET` missing | Set `JWT_SECRET` on the API service |
| `prisma migrate deploy` fails with P1001 | Wrong `DATABASE_URL`, or `sslmode=require` is missing |
| 404 when refreshing a page on Vercel | The root directory isn't `frontend`, so `vercel.json` isn't picked up |
| Seed says "The database already has data" | It is protecting existing data. To start over on a **non-production** database, use `npm run db:reset`, which wipes everything. |
