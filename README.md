# Ledgerly — Service & Invoicing

A calm, focused invoicing workspace for service businesses. Keep customers and services in one place, create invoices, track payments, and download professional PDFs.

![Ledgerly — Invoices overview](docs/invoices.png)

## What you can do

- **Keep customers and services organized** — add, edit, search, archive, restore, or safely delete records that are no longer in use.
- **Create invoices quickly** — start from reusable services or add custom line items, then adjust quantities, prices, and tax rates with live totals.
- **Track payments clearly** — record full or partial payments and see at a glance which invoices are unpaid, partially paid, paid, or overdue.
- **Download polished PDFs** — finalize an invoice to lock its details and get a ready-to-send PDF. Old invoices keep the business and customer details from when they were finalized.
- **Use it on any screen** — works on desktop, tablet, and phone, with light and dark themes, a collapsible sidebar, searchable tables that sort and resize, and mobile-friendly dialogs.
- **Stay in control of your workspace** — one admin account, with every customer, service, invoice, payment, and PDF action protected by sign-in.

## Invoice basics

- **Draft** — still editable; no invoice number assigned yet.
- **Finalized** — numbered and locked; ready to download or send. To change it later, void it and create a new invoice.
- **Void** — kept on record and excluded from outstanding totals; cannot accept payments.
- **Unpaid / Partially paid / Paid** — based on payments recorded against the invoice.
- **Overdue** — a finalized invoice with a remaining balance past its due date.

## Design

Product design is maintained in Penpot: [Ledgerly — Service & Invoicing Design](https://design.penpot.app/?screen=workspace&team-id=fd558256-f8c8-8184-8008-c106854a5dd3&file-id=f58314f6-2d68-802a-8009-244e9958e5aa&page-id=f58314f6-2d68-802a-8009-244e9958e5ab).

It covers the desktop and mobile screens, dark mode, the collapsed sidebar state, the component library, and shared color and type foundations.

## Technical documentation

Looking to set up, deploy, or maintain Ledgerly? Setup, configuration, architecture, database and calculation rules, PDF generation, Podman commands, backups, scripts, tests, and project structure live in [TECHNICAL.md](TECHNICAL.md).

## License

MIT — see [LICENSE](LICENSE).
