# Service & Invoicing — MVP Plan

## Goal
A small web app for one service business to manage customers and reusable services, create invoices, track payment status, and download professional PDF invoices.

The work is **design-first** and **container-first**:
1. Design the product in Figma using shadcn/ui conventions and get approval.
2. Build and run the app with Podman from the start.
3. Keep the MVP small: one business, one admin, one currency, one tax-exclusive pricing model.

## 1. Design first — Figma

### Design direction
- Use **Figma MCP** to create a new design file before writing application code.
- Follow **shadcn/ui** structure and naming so designs translate directly to code.
- Light theme only for MVP. Use token-based colors so dark mode can be added later without redesign.
- Desktop-first admin layout with responsive mobile versions of the main flows.
- Prefer standard shadcn patterns over custom UI: pages, cards, tables, forms, dialogs, sheets, tabs, dropdowns, badges, and toasts.

### Design file contents

**Foundations**
- Color variables mapped to shadcn tokens: `background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`.
- Typography scale using Inter.
- 4px spacing grid, radius, shadows, and focus states.
- Status colors for draft, finalized, void, unpaid, partially paid, paid, and overdue.

**Components**
- Reuse shadcn primitives: Button, Input, Textarea, Label, Select, Combobox, Checkbox, Badge, Card, Table, Tabs, Dialog, AlertDialog, DropdownMenu, Sheet, Tooltip, Skeleton, Sonner.
- Compose only the product-specific pieces needed: `AppShell`, `PageHeader`, `StatusBadge`, `SummaryCard`, `InvoiceLineEditor`, `TotalsPanel`, `PaymentDialog`, empty states, and inline validation states.

**Screens**
- **Login:** centered card with error state.
- **App shell:** sidebar navigation for Invoices, Customers, Services, Settings; top bar with account menu; mobile navigation via Sheet.
- **Invoices list:** summary cards for outstanding and overdue amounts; status filter tabs; table with number, customer, issue date, due date, total, balance, and payment status; row actions; empty state.
- **Invoice editor (draft):** customer picker, issue/due dates, editable line-item table (description, quantity, unit price, tax rate, line total), add custom line, add from service catalog, notes, sticky totals panel, Save draft, Preview, Finalize confirmation. Mobile stacks lines into cards.
- **Finalized invoice:** read-only header and line items, payment history, balance summary, Download PDF, Record payment, Void.
- **Customers:** searchable list, create/edit form, archive confirmation.
- **Services:** list, create/edit form with default price and tax rate, archive confirmation.
- **Settings:** business identity, address, currency, invoice prefix, next number, default tax rate, payment terms.
- **States:** form errors, loading skeletons, empty lists, overpayment error, partially paid, overdue, void confirmation, and success toasts.

**Prototype**
- Connect the primary flow: create invoice → finalize → download PDF → record partial payment → record final payment.

### Figma workflow
1. Create the Figma file and session.
2. Search available design systems/libraries for an existing shadcn/ui library; use it if suitable. Otherwise build the small token/component library above from official shadcn/ui conventions.
3. Build foundations, components, then screens.
4. Inspect screenshots for spacing, overflow, and state coverage; fix issues.
5. Review with the user before implementation. Use the approved frames as the source for code.

## 2. Application architecture

**Stack**
- Next.js (App Router) + TypeScript monolith.
- Tailwind CSS + shadcn/ui, themed with the Figma variables.
- SQLite with Drizzle ORM and migrations.
- Zod validation on the server.
- PDF generated server-side with React-PDF (no headless browser in the container).
- Vitest for calculations and integration tests; one Playwright smoke test for the main flow.
- Single admin login: password hash and session secret from environment variables; signed HttpOnly session cookie; all app pages and mutations protected.

**Data model**
- **Business settings:** business name, contact details, address, tax ID, currency, invoice prefix, next invoice number, default tax rate, payment terms, timezone.
- **Customers:** name, contact person, email, phone, billing address, notes, archived flag, timestamps.
- **Services:** name, description, unit, default price, default tax rate, archived flag, timestamps.
- **Invoices:** customer, lifecycle status (`draft`, `finalized`, `void`), invoice number (assigned on finalization), issue date, due date, notes, totals, issuer snapshot, customer billing snapshot, finalized/voided timestamps and void reason.
- **Invoice lines:** invoice, optional service reference, description, quantity, unit price, tax rate, rounded line subtotal/tax/total, sort order.
- **Payments:** invoice, paid date, amount, method, reference/note, timestamp.

Store money as integer cents, tax rates in basis points (`825` = 8.25%), and quantities with up to 3 decimal places. Dates are date-only strings; “overdue” uses the business timezone.

## 3. Business rules

- Customers and services can be created, edited, listed, searched, and archived. Referenced records are archived, never hard-deleted. Only unused records may be deleted.
- Archiving hides a customer/service from new invoices; existing invoices are unaffected.
- Adding a service to an invoice copies its current description, unit price, and tax rate into the invoice line. Later catalog changes do not alter that line.
- Drafts are editable and deletable and have no invoice number.
- Finalizing runs in one database transaction: validate at least one line, assign the next unique number, save calculated totals and snapshots, and lock the invoice. Finalized invoices cannot be edited or deleted.
- Corrections after finalization require voiding and creating a new invoice. Voided invoices keep their number and remain in records but are excluded from outstanding totals. All payments must be removed before voiding a finalized invoice.
- Payments can be added to finalized, non-void invoices. Reject zero, negative, or over-balance payments. Removing a mistaken payment recalculates status.
- Payment status is never manually stored. It is derived as `Unpaid`, `Partially paid`, or `Paid`; `Overdue` is a separate derived flag when a balance remains after the due date.

### Calculations
```text
line subtotal = round(quantity × unit price, 2)
line tax      = round(line subtotal × tax rate, 2)
subtotal      = sum of line subtotals
tax           = sum of line taxes, grouped by tax rate for display
total         = subtotal + tax
paid          = sum of payments
balance       = total − paid
```

- Tax is exclusive and calculated per line, so one invoice can contain mixed tax rates.
- Use round-half-up to cents at each line.
- One shared pure calculation module powers editor preview, server validation, finalization, and PDF. Server values are authoritative.

## 4. PDF export

- Generate from the saved finalization snapshot so later edits to the business or customer do not change old invoices.
- Content: business identity, invoice number and dates, bill-to details, line-item table, subtotal, tax breakdown by rate, total, payments, balance, and notes/terms.
- Download is available only for finalized and voided invoices. Drafts have no official PDF.
- Filename pattern: `INV-0001.pdf`.

## 5. Pages

- `/login`
- `/invoices` — list, status filters, summary totals
- `/invoices/new` and `/invoices/[id]/edit` — draft editor
- `/invoices/[id]` — finalized/void view, payments, actions
- `/customers` — list and create/edit
- `/services` — list and create/edit
- `/settings` — business settings and numbering

## 6. Podman setup

- Rootless Podman as the runtime target. A multi-stage `Containerfile` builds the Next.js standalone output and runs as a non-root user on port 3000.
- `compose.yaml` compatible with `podman compose` runs one `app` service with a named volume mounted at `/data` for the SQLite database.
- No external database container and no headless browser dependency for PDFs.
- Startup runs database migrations, then starts the app. Add a `/api/health` endpoint for container health checks.
- Environment variables: database path, session secret, admin password hash, business timezone, and node environment. Secrets come from an untracked env file.
- Use `.containerignore` to exclude dependencies, build output, local databases, and secrets from the build context.
- Document build, run, logs, stop, and SQLite backup/restore commands in `README.md`.
- The app must start cleanly with `podman compose up --build`, and data must survive container recreation.

## 7. Build order

1. **Design:** create the Figma file, foundations, components, screens, and prototype; review and approve.
2. **Scaffold:** initialize Next.js, Tailwind, shadcn/ui, and app theme from Figma tokens. Add `Containerfile`, `compose.yaml`, health check, SQLite volume, and migrations.
3. **Foundation:** database schema, single-admin login, protected routes, business settings.
4. **Master data:** customers and services CRUD with archive flow and tests.
5. **Invoice drafts:** line editor, service prefill, shared calculation module with unit tests, live totals.
6. **Finalization:** numbering transaction, lock, snapshots, voiding.
7. **Payments:** add/remove payments, derived statuses, overdue flag, balance validation.
8. **PDF:** template, download route, snapshot test.
9. **Finish:** match remaining Figma states, loading/empty/error handling, Playwright smoke test, README, Podman build/run verification.

## 8. Acceptance checks

- Figma covers all listed screens and states using the shadcn-based tokens/components; implementation matches it.
- A multi-line invoice with mixed tax rates calculates correct rounded totals.
- Finalizing assigns a unique number, locks editing, and yields a matching PDF.
- Partial and full payments update balance and status; overpayments are rejected; overdue filter works.
- Changing customer or business details later does not change an already-finalized invoice or its PDF.
- Unauthenticated visitors cannot view or mutate app data.
- `podman compose up --build` starts a healthy app, and invoice data persists after recreating the container.

## 9. Out of scope for v1

Multiple users/roles/businesses, dark mode, discounts, credit notes, estimates, recurring invoices, tax-inclusive pricing, multiple currencies, emailing invoices, online payment gateways, time tracking, inventory, and accounting integrations.
