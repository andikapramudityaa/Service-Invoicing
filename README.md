# Ledgerly — Service & Invoicing

A focused single-business invoicing app for service businesses: manage customers and reusable services, build invoices with line-level tax, track payments, and download finalized invoices as PDFs.

Built as a **design-first, container-first MVP** with Next.js, shadcn/ui, SQLite, and Podman.

## What is included

- **Customers** — create, edit, search, archive/restore, and delete only when unused. Create/edit uses a responsive modal from the list; direct edit/detail pages remain available for archive/delete controls and bookmarks.
- **Services** — reusable catalog with a default unit, price, and tax rate, plus the same archive and safe-delete rules. Create/edit also runs in a responsive modal.
- **Invoices** — draft, finalize, and void lifecycle with unique sequential numbers assigned on finalization.
- **Responsive, filterable, sortable tables** — invoice, customer, and service lists use searchable filter toolbars (status/archive filters, search apply/clear, preserved query state). From `md` (768px) up, each list is a full-width table that fits its container without a horizontal scrollbar; narrower screens use touch-friendly cards. Invoice due/issued dates share one compact date column at narrower widths so the row stays readable. Click any sortable column header to sort ascending/descending. Drag a column edge to resize it (neighbours compensate so the table still fits), use Left/Right arrow keys while a resize handle is focused, and double-click a handle to reset widths. Widths persist per table in `localStorage`.
- **Collapsible sidebar** — desktop sidebar animates between 240px and a 72px icon rail from the top-bar toggle, uses tooltips when collapsed, keeps the mobile navigation sheet unchanged, and remembers the collapsed state in `localStorage`.
- **Dark mode** — light and dark palettes built from the same semantic tokens, with a Light / Dark / System theme menu (persisted in the browser, system default). PDFs remain light for print.
- **Mobile-aware modals** — customer/service create and edit dialogs, payment dialogs, and confirmations size to the viewport with internal scrolling and pinned action areas on small screens.
- **Line items** — add custom lines or copy services into editable lines; descriptions, prices, and tax rates stay local to the invoice.
- **Calculations** — per-line half-up rounding, subtotal, mixed-rate tax breakdown, total, payments, and balance. Shared functions are used by the browser preview, server validation, and PDF.
- **Payments** — full or partial payments, derived `Unpaid` / `Partially paid` / `Paid` status, overpayment rejection, and payment removal that recalculates status.
- **Overdue** — a derived flag when a finalized invoice still has a balance after its due date, using the business timezone.
- **PDF export** — server-rendered A4 PDFs generated from the finalization snapshot, so later edits to business or customer details never rewrite old invoices.
- **Fast, purposeful motion** — route fade/slide, staggered summary cards, line-item entry, live-total tick, progress-bar grow, notice/dialog transitions, and subtle press/hover feedback; all disabled for `prefers-reduced-motion`.
- **Single-admin auth** — signed, HttpOnly session cookie; every page, server action, and PDF endpoint is protected server-side.

## Design

Figma file: [Service & Invoicing — Product Design](https://www.figma.com/design/mNungI1JFhVYobaSBhswbT)

The design system uses shadcn/ui naming and tokens that map directly to `src/app/globals.css`:

- **Foundations**: 41 color variables, radius tokens, Inter type scale (36 / 30 / 24 / 20 / 18 / 16 / 14 / 12), spacing and status pairings.
- **Components**: Button (5 variants × 2 sizes), Badge (6 tones), Input (4 states), SummaryCard, plus composed patterns.
- **Screens completed in Figma**: cover, Foundations, Components, Login, Invoices overview, Invoice draft editor, and Finalized invoice (desktop).
- **Known limitation**: Figma's Starter plan hit its MCP tool-call limit before the Customers, Services, Settings, mobile, and state/prototype frames could be drawn. Those surfaces in the app follow the completed shadcn-based system rather than separate approved frames. The app's mobile layout, dialogs, sheets, empty states, validation, and toasts were built and visually checked from the foundations/components above.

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
ADMIN_EMAIL=you@example.com
ADMIN_NAME=Your Name
ADMIN_PASSWORD_HASH=<output from the command below>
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

The untracked local `.env` is configured with the demo admin and `npm run db:seed` creates six customers, six services, and six invoices across unpaid, partially paid, paid, and overdue states. Use the credentials from your own `.env`; if you are continuing from the prepared workspace, the local demo login is `maya@northstar.studio` / `ledgerly-demo`. Do not ship those values to a real deployment.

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
| `npm run db:seed:podman` | Build the `seed` container stage and reset the Podman `ledgerly-data` volume, seeding the containerized app. |
| `npm run auth:hash -- "password"` | Print a password hash for `.env`. |

### E2E tests

Start the dev server first (with the local `.env` whose demo password is `ledgerly-demo`):

```bash
npm run dev
# in another terminal
npm run test:e2e
```

The suite runs serially against the local seeded database and covers auth, invoice draft/finalize/PDF/payments/void, draft deletion, customers, services, and settings. Override the target with `BASE_URL=http://localhost:3000 npm run test:e2e` only when the target DB matches the local one (global setup seeds the local `DATABASE_PATH`).

## Project structure

```text
src/
  app/
    (app)/                 authenticated pages: invoices, customers, services, settings
    api/health/route.ts    container health check
    api/invoices/[id]/pdf/ authenticated PDF download
    login/                 sign-in screen
    globals.css            shadcn/ui tokens matching the Figma foundations
    layout.tsx             Inter font, tooltip provider, toaster
  components/
    ui/                    generated shadcn/ui primitives (customized to the design scale)
    app-shell.tsx          sidebar, topbar, mobile navigation sheet
    invoice-editor.tsx     draft editor with live totals and service picker
    invoice-actions.tsx    void, delete draft, remove payment dialogs
    payment-dialog-button.tsx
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
    customers.ts           customer/service queries
    actions/               server actions (auth, customers, services, settings, invoices)
    db/                    schema, connection/migrations, seed
    pdf/invoice-pdf.tsx    React-PDF invoice document
  middleware: none — authorization is enforced in the authenticated layout, actions, and PDF route
drizzle/                   SQL migration + journal
e2e/                       Playwright smoke suite + global seed setup
PLAN.md                    agreed MVP plan
```

Authorization has no middleware layer: the authenticated route-group layout, every server action, and the PDF route check the signed session cookie directly.

## Notes and limits

- **Light and dark themes** built from shared tokens; the theme menu defaults to System and stores the choice in `localStorage`.
- **Single admin, single business, single currency.** No multi-user roles, multi-tenancy, or per-invoice currency switching.
- **No payment gateway** — payments are recorded manually. Card/bank references are free text.
- **No email sending, recurring invoices, estimates, discounts, credit notes, refunds, time tracking, inventory, or accounting integrations.**
- **No audit log** for edits/removals beyond timestamps and the void reason.
- **Security hardening for the live deployment**: set `COOKIE_SECURE=true` behind HTTPS, use strong unique secrets, and restrict network access at the ingress/proxy. The app intentionally has no password reset flow; rotate the hash via `.env` and restart.
- The Next.js dev indicator and hot-reload websockets are development-only; production through Podman does not show them.
