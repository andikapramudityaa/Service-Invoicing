import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { customers, services } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { getInvoiceDetail } from "@/lib/invoices";
import {
  bpsToPercentInput,
  centsToInput,
  formatQuantity,
} from "@/lib/format";
import { InvoiceEditor } from "@/components/invoice-editor";

export const metadata: Metadata = { title: "Edit draft invoice" };

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const invoiceId = Number(id);
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) notFound();

  const invoice = getInvoiceDetail(invoiceId);
  if (!invoice) notFound();
  if (invoice.status !== "draft") redirect(`/invoices/${invoice.id}`);

  const settings = getSettings();
  const db = getDb();
  const customerOptions = db
    .select({
      id: customers.id,
      name: customers.name,
      contactName: customers.contactName,
      email: customers.email,
      archived: customers.archived,
    })
    .from(customers)
    .orderBy(asc(customers.name))
    .all()
    .filter((customer) => !customer.archived || customer.id === invoice.customerId);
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
      invoiceId={invoice.id}
      initial={{
        customerId: invoice.customerId,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        notes: invoice.notes,
        lines: invoice.lines.map((line) => ({
          serviceId: line.serviceId,
          description: line.description,
          quantity: formatQuantity(line.quantityMilli),
          unitPrice: centsToInput(line.unitPriceCents),
          taxRate: bpsToPercentInput(line.taxRateBps),
        })),
      }}
      customers={customerOptions}
      services={activeServices}
      currency={invoice.currency}
      defaultTaxRateBps={settings.defaultTaxRateBps}
      paymentTermsDays={settings.paymentTermsDays}
    />
  );
}
