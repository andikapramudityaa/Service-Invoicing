# Ledgerly — Service & Invoicing

A calm, focused invoicing workspace for service businesses. Keep customers and services in one place, create invoices, track payments, and download professional PDFs.

![Ledgerly — Invoices overview in light and dark themes](docs/screenshots/invoices-light-dark.webp)

*Invoices overview with the seeded demo data. Also available: [full-resolution light capture](docs/invoices.png), [light](docs/screenshots/invoices-light.png), and [dark](docs/screenshots/invoices-dark.png).*

## What you can do

- **Keep customers and services organized** — add, edit, search, archive, restore, or safely delete records that are no longer in use.
- **Create invoices quickly** — start from reusable services or add custom line items, then adjust quantities, prices, and tax rates with live totals.
- **Track payments clearly** — record full or partial payments and see at a glance which invoices are unpaid, partially paid, paid, or overdue.
- **See cashflow clearly** — record business expenses by category and compare them with invoice payments received each month to see your net cashflow.
- **Download polished PDFs** — finalize an invoice to lock its details and get a ready-to-send PDF. Old invoices keep the business and customer details from when they were finalized.
- **Use it on any screen** — works on desktop, tablet, and phone, with light and dark themes, a collapsible sidebar, searchable tables that sort and resize, and mobile-friendly dialogs.
- **Stay in control of your workspace** — one admin account, with every customer, service, invoice, payment, and PDF action protected by sign-in.

## Invoice basics

- **Draft** — still editable; no invoice number assigned yet.
- **Finalized** — numbered and locked; ready to download or send. To change it later, void it and create a new invoice.
- **Void** — kept on record and excluded from outstanding totals; cannot accept payments.
- **Unpaid / Partially paid / Paid** — based on payments recorded against the invoice.
- **Overdue** — a finalized invoice with a remaining balance past its due date.

## Technical documentation

Looking to set up, deploy, or maintain Ledgerly? Setup, configuration, architecture, database and calculation rules, PDF generation, Podman commands, backups, scripts, tests, project structure, and design notes live in [TECHNICAL.md](TECHNICAL.md).

## License

MIT — see [LICENSE](LICENSE).
