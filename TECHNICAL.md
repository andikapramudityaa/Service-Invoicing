# Ledgerly — Technical Notes

Setup, architecture, operations, and maintenance notes for Ledgerly. For the product overview, see [README.md](README.md).

## Stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS v4 + shadcn/ui (Radix primitives)
- SQLite + Drizzle ORM (`better-sqlite3`)
- Zod validation
- `@react-pdf/renderer` for PDFs
- Vitest for unit and database-invariant tests
- Playwright for end-to-end smoke tests
- Podman for the container runtime

## Requirements

- Node.js 24+ (developed on Node 26) and npm 11+
- Podman 6+ with `podman compose` (optional for local development)
- No browser is needed for PDF generation.

## Local development

```bash
npm install
cp .env.example .env
```

Edit `.env`:

```dotenv
DATABASE_PATH=./data/app.db
SESSION_SECRET=<at-least-32-random-characters>
ADMIN_EMAIL=admin@example.com
ADMIN_NAME=Administrator
ADMIN_PASSWORD_HASH=<output from the command below>
ADMIN_PASSWORD=<the same password, used by local E2E tests>
COOKIE_SECURE=false
```

Generate a password hash:

```bash
npm run auth:hash -- "your-password"
# prints: scrypt:<salt>:<hash>
```

Generate a session secret with `openssl rand -hex 32` or any random 32+ character string.

Start the app:

```bash
npm run db:seed   # optional demo data; resets the local ./data/app.db
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Local vs Podman database:** `npm run db:seed` only seeds the local database at `DATABASE_PATH` (default `./data/app.db`). The Podman container uses a separate volume at `/data/app.db`, so seeding locally will not change what the containerized app shows. To seed the Podman volume, keep the container running (or start it first) and run:

```bash
npm run db:seed:podman
```

That command builds the small `seed` stage from the `Containerfile` and runs it with the same `ledgerly-data` volume as the app.

The SQLite database directory is created automatically and pending Drizzle migrations are applied on the first database access (`drizzle/`). First access also creates the singleton settings row if it does not exist.

### Local demo state used in this workspace

The untracked local `.env` is configured with the demo admin and `npm run db:seed` creates six customers, six services, and six invoices across unpaid, partially paid, paid, and overdue states. Use the credentials from your own `.env`; if you are continuing from the prepared workspace, the local demo login is `admin@example.com` / `ledgerly-demo`. Do not ship those values to a real deployment.

`npm run db:seed` **deletes and recreates** customers, services, invoices, lines, payments, and resets settings. Never run it against production data.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_PATH` | Local: no | SQLite file path. Defaults to `./data/app.db`; container uses `/data/app.db`. |
| `MIGRATIONS_DIR` | No | Folder containing Drizzle migrations. Defaults to `./drizzle`; container uses `/app/drizzle`. |
| `SESSION_SECRET` | Yes | HMAC signing key for the session cookie. Must be at least 32 characters. |
| `ADMIN_EMAIL` | Yes | The single admin login email. |
| `ADMIN_NAME` | No | Display name in the sidebar; defaults to "Administrator". |
| `ADMIN_PASSWORD_HASH` | Yes | Password hash produced by `npm run auth:hash -- "password"`. |
| `ADMIN_PASSWORD` | E2E only | Plaintext password used by Playwright tests; must match `ADMIN_PASSWORD_HASH`. The app itself never reads this value. |
| `COOKIE_SECURE` | No | Set to `true` behind HTTPS so the session cookie gets the `Secure` flag. Defaults to false. |

## Business rules

- **Draft** invoices are editable and deletable and have no invoice number.
- **Finalizing** validates the draft, assigns the next unique number, stores rounded totals, and captures issuer/customer snapshots in one transaction. Finalized invoices cannot be edited or deleted.
- **Voiding** keeps the number and record, excludes the invoice from outstanding totals, and requires all payments to be removed first. Voided invoices never accept payments.
- **Payment status** is derived from finalized total and payments: `Unpaid`, `Partially paid`, or `Paid`. It is not stored. `Overdue` is a separate derived flag (`balance > 0` and due date before today in the business timezone).
- **Archiving** a customer or service hides it from new invoices. Existing invoices and drafts remain readable.
- **Deleting** a customer/service is allowed only when no invoice references it; otherwise archive it. Drafts can be deleted; finalized/void invoices cannot.
- **Numbering** uses `invoicePrefix` + zero-padded 4-digit sequence, allocated at finalization. Existing numbers are skipped if settings were edited manually; numbers are never reused.
- **Currency** is a single business-wide currency from Settings. Amounts are stored as integer cents; tax rates are stored in basis points; quantities in thousandths.
- **Tax** is exclusive and computed per line. Line subtotal and tax each round half-up to cents; tax is then grouped by rate for display.
- **Cashflow** is shown for one selected month at a time, defaulting to the current month in the business timezone. **Cash in** is the sum of payments whose `paidOn` date falls in that month; **Expenses** is the sum of expenses whose `spentOn` date falls in that month; **Net cashflow** is cash in minus expenses. Switching months does not depend on invoice issue/due dates.
- **Expenses** require a spent date, payee/vendor, category, payment method, and an amount greater than zero; description and reference are optional. Expenses can be created, edited, and permanently deleted. Searching or filtering by category only narrows the visible list and does not change the monthly totals.
- **Payments and cashflow** stay in sync: recording or removing an invoice payment revalidates the cashflow page so the selected month's cash in and net update immediately. Payments must be removed before an invoice can be voided, so voided invoices never contribute to cash in.

```text
line subtotal = round_half_up(quantity × unit price, 2)
line tax      = round_half_up(line subtotal × tax rate, 2)
subtotal      = Σ line subtotal
tax           = Σ line tax
total         = subtotal + tax
paid          = Σ payments
balance       = total − paid
```

## PDFs

- Generated server-side with React-PDF from the invoice's finalized snapshot (`issuerSnapshot`, `customerSnapshot`, lines, payments).
- Includes business identity, customer billing details, invoice metadata, line table, subtotal, tax breakdown by rate, total, payments, balance, and notes.
- Finalized and voided invoices are downloadable; drafts are not.
- Download endpoint: `GET /api/invoices/[id]/pdf` (session required, `Content-Disposition: attachment`, filename like `INV-0012.pdf`).
- Voided invoices include a visible VOID band with the reason and are still available as records.

## Podman

The repository includes:

- `Containerfile` — multi-stage build; Next.js standalone output; non-root `nextjs` user; SQLite volume at `/data`; optional Docker `HEALTHCHECK`; no PDF browser dependency.
- `compose.yaml` — one `app` service, port 3000, environment from `.env`, persistent named volume `ledgerly-data` at `/data`, and a health check that Podman honours.
- `.containerignore` — excludes dependencies, build output, local databases, tests, and secrets from the build context.

```bash
# from the project root, with a valid .env present
podman compose up --build -d

# check
podman compose ps
podman compose logs -f app
curl http://localhost:3000/api/health

# stop (keeps data)
podman compose down
```

The container starts with an empty database and applies migrations on first request. Log in with the admin from `.env`, complete Settings (required before finalizing an invoice), then add customers/services. To load demo data into the Podman volume:

```bash
npm run db:seed:podman
```

This resets the data in the `ledgerly-data` volume and can be run while the app container is up; the running app shows the seeded rows on the next request. For local development data, use `npm run db:seed` instead.

Equivalent Podman commands:

```bash
podman compose --profile seed build seed
podman compose --profile seed run --rm seed
```

### Backup and restore

The named volume is fixed as `ledgerly-data`:

```bash
# backup (safe while the app is stopped)
podman compose stop app
podman volume export ledgerly-data -o ledgerly-data-backup.tar
podman compose start app

# restore (replaces current data)
podman compose down
podman volume rm ledgerly-data
podman volume create ledgerly-data
podman volume import ledgerly-data ledgerly-data-backup.tar
podman compose up -d
```

You can also copy the live database out of the container with the SQLite backup API:

```bash
podman compose exec app node -e "const D=require('better-sqlite3');const db=new D('/data/app.db');db.backup('/data/backup.db').then(()=>console.log('backup written to /data/backup.db'))"
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js dev server. |
| `npm run build` | Production build (uses `.next/standalone` output). |
| `npm run start` | Start the production server locally. |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`). |
| `npm run lint` | ESLint. |
| `npm test` | Unit tests plus SQLite domain-invariant tests (Vitest). |
| `npm run test:e2e` | Playwright smoke suite (needs the dev server on `localhost:3000`; global setup reseeds the local DB). |
| `npm run db:generate` | Generate a Drizzle migration after editing `src/lib/db/schema.ts`. |
| `npm run db:seed` | Reset the local database (`DATABASE_PATH`, default `./data/app.db`) and insert demo data. |
| `npm run screenshots:showcase` | Capture the light/dark Invoices showcase and composite it into `docs/screenshots/invoices-light-dark.webp` (see below). |
| `npm run db:seed:podman` | Build the `seed` container stage and reset the Podman `ledgerly-data` volume, seeding the containerized app. |
| `npm run auth:hash -- "password"` | Print a password hash for `.env`. |

### E2E tests

Playwright loads `.env` (with shell environment variables taking precedence) so the tests and seed step use the same `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `DATABASE_PATH` as the app. `ADMIN_PASSWORD` must match the password behind `ADMIN_PASSWORD_HASH`.

Start the dev server first:

```bash
npm run dev
# in another terminal
npm run test:e2e
```

The suite runs serially against the local seeded database and covers auth, invoice draft/finalize/PDF/payments/void, draft deletion, customers, services, settings, cashflow expenses, and table interactions. Override the target with `BASE_URL=http://localhost:3000 npm run test:e2e` only when the target DB matches the local one (global setup seeds the local `DATABASE_PATH`).

### Showcase screenshots

`npm run screenshots:showcase` logs in, opens `/invoices` at 1440×960 (device scale factor 1), captures the seeded overview in light mode, switches to dark mode through the theme toggle without reloading, then composites the pair into a diagonal split (`docs/screenshots/invoices-light-dark.webp`, dark clipped to the top-left polygon from 72% across the top edge to 48% across the bottom edge, with a 2 px `#27272a` seam). It requires a running server and ImageMagick (`magick`), writes `docs/screenshots/invoices-light.png` and `docs/screenshots/invoices-dark.png`, and checks that the WebP stays under 250 KB.

Use a fresh temp database so the local `data/app.db` is untouched:

```bash
DATABASE_PATH=/tmp/opencode/ledgerly-capture/app.db npm run db:seed
DATABASE_PATH=/tmp/opencode/ledgerly-capture/app.db npm run dev -- -p 3100
# in another terminal
BASE_URL=http://localhost:3100 npm run screenshots:showcase
```

For a production server, run `npm run build` first and use `npm run start -- -p 3100` with the same `DATABASE_PATH`. Credentials default to `admin@example.com` / `ledgerly-demo` and can be overridden with `ADMIN_EMAIL` and `ADMIN_PASSWORD`; see the header of `scripts/capture-showcase.mjs` for all output, geometry, and colour overrides.

## Security and deployment notes

- Authorization has no middleware layer: the authenticated route-group layout, every server action, and the PDF route check the signed session cookie directly.
- Set `COOKIE_SECURE=true` behind HTTPS, use strong unique secrets, and restrict network access at the ingress/proxy.
- The app intentionally has no password reset flow; rotate the admin password hash in `.env` and restart.
- Sessions are stateless for 7 days: changing `ADMIN_PASSWORD_HASH` does not revoke existing sessions, but changing `ADMIN_EMAIL` or rotating `SESSION_SECRET` does.
- There is no login rate limiting in the app; add throttling at the proxy if exposed to the internet.
- SQLite runs in WAL mode. Use the documented volume export or SQLite backup API; copying `app.db` alone while the app is running may miss recent writes.
- Migrations run automatically on startup with no down migrations; back up before upgrading images.

## Project structure

```text
src/
  app/
    (app)/                 authenticated pages: invoices, customers, services, cashflow, settings
    api/health/route.ts    container health check
    api/invoices/[id]/pdf/ authenticated PDF download
    login/                 sign-in screen
    globals.css            design tokens and theme foundations
    layout.tsx             Inter font, tooltip provider, toaster
  components/
    ui/                    generated shadcn/ui primitives (customized to the design scale)
    app-shell.tsx          sidebar, topbar, mobile navigation sheet
    invoice-editor.tsx     draft editor with live totals and service picker
    invoice-actions.tsx    void, delete draft, remove payment dialogs
    payment-dialog-button.tsx
    expense-table.tsx      searchable/sortable/resizable expense list + mobile edit controls
    expense-dialog.tsx     responsive create/edit/delete expense modal
    expense-form.tsx       expense fields and validation
    expense-category-filter.tsx
    customer-form.tsx, customer-danger-actions.tsx
    service-form.tsx, service-danger-actions.tsx
    settings-form.tsx
    ...
  lib/
    calculations.ts        money, quantity, tax, rounding, payment status
    format.ts              parsing + display helpers (client-safe)
    validation.ts          Zod input schemas
    auth.ts, password.ts   session signing and scrypt password verification
    settings.ts            settings + snapshot builders
    invoices.ts            invoice/payment domain rules and queries
    cashflow.ts            monthly cash in/out summary and expense CRUD
    customers.ts           customer/service queries
    actions/               server actions (auth, customers, services, settings, invoices, expenses)
    db/                    schema, connection/migrations, seed
    pdf/invoice-pdf.tsx    React-PDF invoice document
drizzle/                   SQL migration + journal
e2e/                       Playwright smoke suite + global seed setup
```
