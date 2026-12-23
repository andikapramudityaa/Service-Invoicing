import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  customers,
  invoiceLines,
  invoices,
  payments,
  services,
} from "@/lib/db/schema";
import type { CustomerRow, ServiceRow } from "@/lib/db/schema";

export interface CustomerListItem {
  id: number;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  billingAddress: string;
  notes: string;
  archived: boolean;
  invoiceCount: number;
  outstandingCents: number;
}

export function getCustomer(id: number): CustomerRow | null {
  const db = getDb();
  return db.select().from(customers).where(eq(customers.id, id)).get() ?? null;
}

export function listCustomers(options: { q?: string; archived?: boolean } = {}): CustomerListItem[] {
  const db = getDb();
  const archived = options.archived ?? false;
  const query = (options.q ?? "").trim().toLowerCase();

  const rows = db
    .select()
    .from(customers)
    .where(eq(customers.archived, archived))
    .orderBy(asc(customers.name))
    .all();
  const invoiceRows = db
    .select({
      id: invoices.id,
      customerId: invoices.customerId,
      status: invoices.status,
      totalCents: invoices.totalCents,
    })
    .from(invoices)
    .all();
  const paymentRows = db
    .select({ invoiceId: payments.invoiceId, amountCents: payments.amountCents })
    .from(payments)
    .all();

  const paidByInvoice = new Map<number, number>();
  for (const row of paymentRows) {
    paidByInvoice.set(row.invoiceId, (paidByInvoice.get(row.invoiceId) ?? 0) + row.amountCents);
  }

  const counts = new Map<number, { count: number; outstandingCents: number }>();
  for (const inv of invoiceRows) {
    const current = counts.get(inv.customerId) ?? { count: 0, outstandingCents: 0 };
    current.count += 1;
    if (inv.status === "finalized") {
      const paid = paidByInvoice.get(inv.id) ?? 0;
      current.outstandingCents += Math.max(0, inv.totalCents - paid);
    }
    counts.set(inv.customerId, current);
  }

  return rows
    .filter((row) => {
      if (!query) return true;
      return `${row.name} ${row.contactName} ${row.email} ${row.phone}`
        .toLowerCase()
        .includes(query);
    })
    .map((row) => {
      const info = counts.get(row.id) ?? { count: 0, outstandingCents: 0 };
      return {
        id: row.id,
        name: row.name,
        contactName: row.contactName,
        email: row.email,
        phone: row.phone,
        billingAddress: row.billingAddress,
        notes: row.notes,
        archived: row.archived,
        invoiceCount: info.count,
        outstandingCents: info.outstandingCents,
      };
    });
}

export function customerHasInvoices(customerId: number): boolean {
  const db = getDb();
  const rows = db
    .select({ id: invoices.id })
    .from(invoices)
    .where(eq(invoices.customerId, customerId))
    .limit(1)
    .all();
  return rows.length > 0;
}

export interface ServiceListItem {
  row: ServiceRow;
  usageCount: number;
}

export function getService(id: number): ServiceRow | null {
  const db = getDb();
  return db.select().from(services).where(eq(services.id, id)).get() ?? null;
}

export function listServices(options: { q?: string; archived?: boolean } = {}): ServiceListItem[] {
  const db = getDb();
  const archived = options.archived ?? false;
  const query = (options.q ?? "").trim().toLowerCase();
  const rows = db
    .select()
    .from(services)
    .where(eq(services.archived, archived))
    .orderBy(asc(services.name))
    .all();
  const lineRows = db.select({ serviceId: invoiceLines.serviceId }).from(invoiceLines).all();
  const usage = new Map<number, number>();
  for (const line of lineRows) {
    if (line.serviceId != null) usage.set(line.serviceId, (usage.get(line.serviceId) ?? 0) + 1);
  }
  return rows
    .filter((row) => {
      if (!query) return true;
      return `${row.name} ${row.description} ${row.unit}`.toLowerCase().includes(query);
    })
    .map((row) => ({ row, usageCount: usage.get(row.id) ?? 0 }));
}

export function serviceHasInvoiceLines(serviceId: number): boolean {
  const db = getDb();
  const rows = db
    .select({ id: invoiceLines.id })
    .from(invoiceLines)
    .where(eq(invoiceLines.serviceId, serviceId))
    .limit(1)
    .all();
  return rows.length > 0;
}
