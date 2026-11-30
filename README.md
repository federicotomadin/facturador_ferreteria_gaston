# Ferretería Gastón — Inventory & Sales

Stock control, point-of-sale and receipts for a hardware store. Scope and roadmap: [`plan.md`](plan.md).

| Folder      | Stack                          | Deploy                 |
| ----------- | ------------------------------ | ---------------------- |
| `frontend/` | React + Vite + Tailwind CSS    | GitHub Pages           |
| `backend/`  | NestJS + Prisma 7 + PostgreSQL | Render (`render.yaml`) |

Database: Supabase in production, Docker locally.

## Local development

Requirements: Node 24, Docker.

```bash
# 1. Database (Postgres on localhost:5433)
docker compose up -d

# 2. Backend (http://localhost:3000/api)
cd backend
cp .env.example .env
npm install
npm run db:migrate
npm run start:dev

# 3. Frontend (http://localhost:5173)
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

## Importing the product list

The price list CSV is business data and is never committed (`*.csv` is gitignored).

```bash
cd backend
npm run import:prices -- ../LISTA_ROOFTECH_Precios_Venta.csv --dry-run   # preview only
npm run import:prices -- ../LISTA_ROOFTECH_Precios_Venta.csv
```

The import is safe to re-run: products are upserted by code, and stock, cost, minimum stock and
manually changed categories are kept. Every problem found (zero prices, duplicated codes,
uncategorized products...) is written to `import-review.csv` next to the input file.

### Initial stock

The "Stock" sheet of the store's spreadsheet (`.xlsx`, also gitignored) loads `Saldo` as the stock
and `Costo` as the cost. Products missing from the price list are created with price 0.

```bash
cd backend
npm run import:stock -- "../28-09-2026 LISTA FERRETERIA ROOFTECH.xlsx" --dry-run
npm run import:stock -- "../28-09-2026 LISTA FERRETERIA ROOFTECH.xlsx"
```

It can be re-run until the first sale; after that it refuses (it would undo the sales) unless
`--force` is passed. Negative or invalid balances, duplicated codes, etc. go to
`import-stock-review.csv`.

## Tests

```bash
cd backend
npm test           # unit tests
npm run test:e2e   # needs the local database
npm run lint
```

## Deploy

1. **Supabase**: Project → **Connect** → copy **Session pooler** into `DIRECT_URL` and **Transaction
   pooler** into `DATABASE_URL` (paste the whole string; replace only the password placeholder).
   If the app reports `(ENOTFOUND) tenant/user postgres.<ref> not found`, the pooler host or
   `postgres.<project-ref>` username does not match the dashboard — it is usually not the password.
   Encode reserved characters in the password in the URL (`*` → `%2A`).
2. **Render**: Dashboard → **New** → **Blueprint** → this repo (`render.yaml`). Set at least:
   `DATABASE_URL`, `DIRECT_URL`, `FRONTEND_URL`, `JWT_SECRET` (e.g. `openssl rand -base64 48`),
   `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` (seed runs on start). Optional: `BREVO_API_KEY` +
   `EMAIL_FROM_ADDRESS` for forgot-password email. After deploy, `GET /api/health` should return
   `{"status":"ok"}` (not 404).
3. **GitHub Pages**: Settings → Pages → GitHub Actions. Repository variable `VITE_API_URL` =
   `https://<your-render-service>.onrender.com/api` (include `/api`). `FRONTEND_URL` on Render must
   list the Pages origin (comma-separated if you use more than one).
4. **Weekly report email** (optional): set `CRON_SECRET` on Render and as repo secret `CRON_SECRET`
   (same value). The workflow `.github/workflows/weekly-report.yml` calls
   `POST /api/reports/weekly-email/dispatch` every Monday. Without Brevo, use **Reportes → Enviar por
   email** only after configuring `BREVO_API_KEY` and `EMAIL_FROM_ADDRESS`.

### Local DB while fixing Supabase

```bash
docker compose up -d
cd backend
# In .env, comment the Supabase URLs and uncomment the localhost:5433 pair from .env.example
npm run db:migrate   # or: npx prisma migrate deploy
npm run db:seed
npm run start:dev
```
