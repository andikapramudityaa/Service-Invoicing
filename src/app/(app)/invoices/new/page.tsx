import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { customers, services } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { addDaysISO, getTodayISO } from "@/lib/format";
import { InvoiceEditor } from "@/components/invoice-editor";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage() {
  const settings = getSettings();
  const today = getTodayISO(settings.timezone);
  const db = getDb();
  const activeCustomers = db
    .select({
      id: customers.id,
      name: customers.name,
      contactName: customers.contactName,
      email: customers.email,
      archived: customers.archived,
    })
    .from(customers)
    .where(eq(customers.archived, false))
    .orderBy(asc(customers.name))
    .all();
  const activeServices = db
    .select({
      id: services.id,
      name: services.name,
      description: services.description,
      unit: services.unit,
      defaultUnitPriceCents: services.defaultUnitPriceCents,
      defaultTaxRateBps: services.defaultTaxRateBps,
    })
    .from(services)
    .where(eq(services.archived, false))
    .orderBy(asc(services.name))
    .all();

  return (
    <InvoiceEditor
      invoiceId={null}
      initial={{
        customerId: null,
        issueDate: today,
        dueDate: addDaysISO(today, settings.paymentTermsDays),
        notes: settings.paymentTermsNotes,
        lines: [],
      }}
      customers={activeCustomers}
      services={activeServices}
      currency={settings.currency}
      defaultTaxRateBps={settings.defaultTaxRateBps}
      paymentTermsDays={settings.paymentTermsDays}
    />
  );
}
