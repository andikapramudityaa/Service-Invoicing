import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SettingsInput } from "@/lib/types";

type DbModule = typeof import("@/lib/db");
type SchemaModule = typeof import("@/lib/db/schema");
type InvoicesModule = typeof import("@/lib/invoices");
type SettingsModule = typeof import("@/lib/settings");
type CustomersModule = typeof import("@/lib/customers");

let dbModule: DbModule;
let schema: SchemaModule;
let invoices: InvoicesModule;
let settingsApi: SettingsModule;
let customersApi: CustomersModule;
let tempDir: string;

const BASE_SETTINGS: SettingsInput = {
  businessName: "Original Studio",
  email: "billing@studio.test",
  phone: "",
  addressLine1: "1 Test Way",
  addressLine2: "",
  city: "Portland",
  region: "OR",
  postalCode: "97204",
  taxId: "",
  currency: "USD",
  invoicePrefix: "INV-",
  nextInvoiceNumber: 1,
  defaultTaxRateBps: 825,
  paymentTermsDays: 14,
  paymentTermsNotes: "Net 14",
  timezone: "UTC",
};

const DRAFT = {
  issueDate: "2026-01-01",
  dueDate: "2026-01-15",
  notes: "Net 14",
  lines: [
    { serviceId: null, description: "Workshop", quantityMilli: 1000, unitPriceCents: 85000, taxRateBps: 0 },
    { serviceId: null, description: "Audit", quantityMilli: 6000, unitPriceCents: 12000, taxRateBps: 825 },
  ],
};

function createCustomer(name = "Original Customer") {
  const now = new Date().toISOString();
  return dbModule
    .getDb()
    .insert(schema.customers)
    .values({
      name,
      contactName: "",
      email: "",
      phone: "",
      billingAddress: "1 Customer St",
      notes: "",
      archived: false,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

function expectDomainErrorSync(action: () => unknown, pattern: RegExp) {
  expect(action).toThrow(pattern);
}

describe("invoice database invariants", () => {
  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ledgerly-test-"));
    process.env.DATABASE_PATH = path.join(tempDir, "test.db");
    process.env.MIGRATIONS_DIR = path.resolve(process.cwd(), "drizzle");
    dbModule = await import("@/lib/db");
    schema = await import("@/lib/db/schema");
    invoices = await import("@/lib/invoices");
    settingsApi = await import("@/lib/settings");
    customersApi = await import("@/lib/customers");
  });

  afterAll(() => {
    try {
      dbModule.getDbHolder().sqlite.close();
    } catch {
      // Ignore cleanup failures in tests.
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    const db = dbModule.getDb();
    db.delete(schema.payments).run();
    db.delete(schema.invoiceLines).run();
    db.delete(schema.invoices).run();
    db.delete(schema.services).run();
    db.delete(schema.customers).run();
    settingsApi.updateSettings(BASE_SETTINGS);
  });

  it("calculates totals on save, assigns a unique number on finalize, and locks the invoice", () => {
    const customer = createCustomer();
    const draft = { ...DRAFT, customerId: customer.id };

    const id = invoices.saveDraft(null, draft);
    const saved = invoices.getInvoiceDetail(id)!;
    expect(saved.status).toBe("draft");
    expect(saved.number).toBeNull();
    expect(saved.subtotalCents).toBe(157000);
    expect(saved.taxCents).toBe(5940);
    expect(saved.totalCents).toBe(162940);

    const first = invoices.finalizeDraft(id, draft);
    expect(first).toEqual({ id, number: "INV-0001" });
    const finalized = invoices.getInvoiceDetail(id)!;
    expect(finalized.status).toBe("finalized");
    expect(finalized.totalCents).toBe(162940);
    expect(finalized.paymentStatus).toBe("unpaid");
    expect(finalized.issuerSnapshot?.businessName).toBe("Original Studio");
    expect(finalized.customerSnapshot?.name).toBe("Original Customer");

    expectDomainErrorSync(() => invoices.saveDraft(id, draft), /locked/i);
    expectDomainErrorSync(() => invoices.deleteDraft(id), /cannot be deleted/i);

    const secondCustomer = createCustomer("Second Customer");
    const second = invoices.finalizeDraft(null, { ...draft, customerId: secondCustomer.id });
    expect(second.number).toBe("INV-0002");
    expect(settingsApi.getSettings().nextInvoiceNumber).toBe(3);
  });

  it("enforces payments and voids, and recalculates status when payments change", async () => {
    const customer = createCustomer();
    const draft = { ...DRAFT, customerId: customer.id };
    const { id } = invoices.finalizeDraft(null, draft);
    const total = invoices.getInvoiceDetail(id)!.totalCents;

    invoices.recordPayment(id, {
      amountCents: 50000,
      paidOn: "2026-01-05",
      method: "Bank transfer",
      reference: "ACH-1",
    });
    expect(invoices.getInvoiceDetail(id)!.paymentStatus).toBe("partial");

    expectDomainErrorSync(
      () =>
        invoices.recordPayment(id, {
          amountCents: total,
          paidOn: "2026-01-06",
          method: "Cash",
          reference: "",
        }),
      /remaining balance/i,
    );

    invoices.recordPayment(id, {
      amountCents: total - 50000,
      paidOn: "2026-01-06",
      method: "Cash",
      reference: "",
    });
    expect(invoices.getInvoiceDetail(id)!.paymentStatus).toBe("paid");
    expect(invoices.getInvoiceDetail(id)!.balanceCents).toBe(0);

    expectDomainErrorSync(() => invoices.voidInvoice(id, "Wrong dates"), /Remove all recorded payments/i);

    for (const payment of invoices.getInvoiceDetail(id)!.payments) {
      invoices.deletePayment(payment.id);
    }
    expect(invoices.getInvoiceDetail(id)!.paymentStatus).toBe("unpaid");

    invoices.voidInvoice(id, "Wrong dates");
    const voided = invoices.getInvoiceDetail(id)!;
    expect(voided.status).toBe("void");
    expect(voided.number).toBe("INV-0001");
    expect(voided.voidReason).toBe("Wrong dates");
    expect(voided.overdue).toBe(false);

    expectDomainErrorSync(
      () =>
        invoices.recordPayment(id, {
          amountCents: 100,
          paidOn: "2026-01-07",
          method: "Cash",
          reference: "",
        }),
      /Voided invoices/i,
    );
    expectDomainErrorSync(() => invoices.finalizeDraft(id, draft), /Only draft invoices/i);
  });

  it("keeps finalized snapshots and PDF inputs immutable after business or customer edits", () => {
    const customer = createCustomer();
    const draft = { ...DRAFT, customerId: customer.id };
    const first = invoices.finalizeDraft(null, draft);

    settingsApi.updateSettings({ ...BASE_SETTINGS, businessName: "Renamed Studio", nextInvoiceNumber: 2 });
    dbModule
      .getDb()
      .update(schema.customers)
      .set({ name: "Renamed Customer", updatedAt: new Date().toISOString() })
      .where(eq(schema.customers.id, customer.id))
      .run();

    const old = invoices.getInvoiceDetail(first.id)!;
    expect(old.issuerSnapshot?.businessName).toBe("Original Studio");
    expect(old.customerSnapshot?.name).toBe("Original Customer");
    expect(old.totalCents).toBe(162940);

    // The list and PDF continue to show the snapshot captured at finalization.
    const listView = invoices.listInvoices();
    expect(listView.items.find((item) => item.id === first.id)?.customerName).toBe(
      "Original Customer",
    );

    const second = invoices.finalizeDraft(null, draft);
    const fresh = invoices.getInvoiceDetail(second.id)!;
    expect(fresh.issuerSnapshot?.businessName).toBe("Renamed Studio");
    expect(fresh.customerSnapshot?.name).toBe("Renamed Customer");
    expect(second.number).toBe("INV-0002");

    expect(customersApi.customerHasInvoices(customer.id)).toBe(true);
  });
});
