# StockMaster web app (frontend)

The React 19 + TypeScript + Vite + Tailwind CSS frontend for StockMaster. The project overview, setup and demo logins are in the [main README](../README.md).

```bash
npm install
cp .env.example .env.local   # VITE_API_URL=http://localhost:3000
npm run dev                  # http://localhost:5173
```

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and production build (`dist/`) |
| `npm run lint` | ESLint |
| `npm run preview` | Serve the build locally |

Layout of `src/`:

| Folder | Contents |
|---|---|
| `pages/` | One folder per screen: dashboard, products, inventory (with the ledger and adjustments), purchases, sales, reports, users… |
| `components/layout/` | Sidebar (collapsible on desktop, off-canvas on phones) and the main layout |
| `components/ui/` | Modal and cancel-with-reason dialog |
| `context/AuthContext.tsx` | Signed-in user and token |
| `routes/` | Login guard (`ProtectedRoute`) and role guard (`RequireRole`) |
| `utils/` | Formatting, API error messages, role checks |
| `services/api.ts` | Axios instance: adds the token and signs out on `401` |

In production the app is published to GitHub Pages by `.github/workflows/deploy-frontend.yml`. The workflow builds with `BASE_PATH=/<repo>/`, which `vite.config.ts` and the router both use, and copies `index.html` to `404.html` so deep links work. See [Deployment](../docs/DEPLOYMENT.md).

The user guide with screenshots is [docs/USER_GUIDE.md](../docs/USER_GUIDE.md).
