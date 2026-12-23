import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  settings,
  type CustomerRow,
  type IssuerSnapshot,
  type SettingsRow,
} from "@/lib/db/schema";
import type { SettingsInput } from "@/lib/types";

export function getPaymentTermsLabel(days: number): string {
  return days === 0 ? "Due on receipt" : `Net ${days}`;
}

export function getSettings(): SettingsRow {
  const db = getDb();
  const existing = db.select().from(settings).where(eq(settings.id, 1)).get();
  if (existing) return existing;

  db.insert(settings)
    .values({
      id: 1,
      businessName: "",
      email: "",
      phone: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      region: "",
      postalCode: "",
      taxId: "",
      currency: "USD",
      invoicePrefix: "INV-",
      nextInvoiceNumber: 1,
      defaultTaxRateBps: 0,
      paymentTermsDays: 14,
      paymentTermsNotes: "",
      timezone: "UTC",
      updatedAt: new Date().toISOString(),
    })
    .onConflictDoNothing()
    .run();

  return db.select().from(settings).where(eq(settings.id, 1)).get()!;
}

export function updateSettings(input: SettingsInput): SettingsRow {
  getSettings();
  const db = getDb();
  db.update(settings)
    .set({
      businessName: input.businessName,
      email: input.email,
      phone: input.phone,
      addressLine1: input.addressLine1,
      addressLine2: input.addressLine2,
      city: input.city,
      region: input.region,
      postalCode: input.postalCode,
      taxId: input.taxId,
      currency: input.currency,
      invoicePrefix: input.invoicePrefix,
      nextInvoiceNumber: input.nextInvoiceNumber,
      defaultTaxRateBps: input.defaultTaxRateBps,
      paymentTermsDays: input.paymentTermsDays,
      paymentTermsNotes: input.paymentTermsNotes,
      timezone: input.timezone,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(settings.id, 1))
    .run();
  return getSettings();
}

export function buildIssuerSnapshot(row: SettingsRow): IssuerSnapshot {
  const addressLines = [
    row.addressLine1,
    row.addressLine2,
    [row.city, row.region, row.postalCode].filter(Boolean).join(", "),
  ].filter(Boolean);

  return {
    businessName: row.businessName,
    email: row.email,
    phone: row.phone,
    addressLines,
    taxId: row.taxId,
    currency: row.currency,
    paymentTermsLabel: getPaymentTermsLabel(row.paymentTermsDays),
    defaultNotes: row.paymentTermsNotes,
  };
}

export function formatBusinessAddress(row: SettingsRow): string[] {
  return buildIssuerSnapshot(row).addressLines;
}

export function buildCustomerSnapshot(row: CustomerRow) {
  return {
    name: row.name,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    billingAddress: row.billingAddress,
  };
}
