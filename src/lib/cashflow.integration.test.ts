import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SettingsInput } from "@/lib/types";

type DbModule = typeof import("@/lib/db");
type SchemaModule = typeof import("@/lib/db/schema");
type CashflowModule = typeof import("@/lib/cashflow");
type InvoicesModule = typeof import("@/lib/invoices");
type SettingsModule = typeof import("@/lib/settings");

let dbModule: DbModule;
let schema: SchemaModule;
let cashflow: CashflowModule;
let invoices: InvoicesModule;
let settingsApi: SettingsModule;
let tempDir: string;

const BASE_SETTINGS: SettingsInput = {
  businessName: "Cashflow Studio",
  email: "billing@cashflow.test",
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

function createCustomer() {
  const now = new Date().toISOString();
  return dbModule
    .getDb()
    .insert(schema.customers)
    .values({
      name: "Cashflow Customer",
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

describe("cashflow and expense invariants", () => {
  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ledgerly-cashflow-test-"));
    process.env.DATABASE_PATH = path.join(tempDir, "test.db");
    process.env.MIGRATIONS_DIR = path.resolve(process.cwd(), "drizzle");
    dbModule = await import("@/lib/db");
    schema = await import("@/lib/db/schema");
    cashflow = await import("@/lib/cashflow");
    invoices = await import("@/lib/invoices");
    settingsApi = await import("@/lib/settings");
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
    db.delete(schema.expenses).run();
    db.delete(schema.payments).run();
    db.delete(schema.invoiceLines).run();
    db.delete(schema.invoices).run();
    db.delete(schema.customers).run();
    settingsApi.getSettings();
    settingsApi.updateSettings(BASE_SETTINGS);
  });

  it("sums monthly payments and expenses, filters the expense list, and keeps monthly totals", () => {
    const customer = createCustomer();
    const draft = {
      customerId: customer.id,
      issueDate: "2026-12-01",
      dueDate: "2026-12-15",
      notes: "Net 14",
      lines: [
        {
          serviceId: null,
          description: "Workshop",
          quantityMilli: 1000,
          unitPriceCents: 50_000,
          taxRateBps: 0,
        },
      ],
    };
    const invoiceId = invoices.saveDraft(null, draft);
    invoices.finalizeDraft(invoiceId, draft);
    invoices.recordPayment(invoiceId, {
      paidOn: "2026-12-10",
      amountCents: 49_000,
      method: "Bank transfer",
      reference: "ACH-1",
    });
    invoices.recordPayment(invoiceId, {
      paidOn: "2027-01-02",
      amountCents: 1_000,
      method: "Cash",
      reference: "",
    });

    const figmaId = cashflow.createExpense({
      spentOn: "2026-12-05",
      vendor: "Figma",
      category: "Software",
      description: "Design seats",
      amountCents: 4_500,
      paymentMethod: "Card",
      reference: "Visa",
    });
    cashflow.createExpense({
      spentOn: "2026-12-10",
      vendor: "Studio Photographer",
      category: "Contractors",
      description: "Product photography",
      amountCents: 85_000,
      paymentMethod: "Bank transfer",
      reference: "ACH-9",
    });
    cashflow.createExpense({
      spentOn: "2026-11-30",
      vendor: "Paper & Post",
      category: "Office",
      description: "Packaging",
      amountCents: 2_000,
      paymentMethod: "Card",
      reference: "",
    });

    const december = cashflow.listCashflow({ month: "2026-12" });
    expect(december.monthLabel).toBe("December 2026");
    expect(december.summary).toEqual({
      cashInCents: 49_000,
      paymentCount: 1,
      expensesCents: 89_500,
      expenseCount: 2,
      netCents: -40_500,
    });
    expect(december.items.map((item) => item.vendor)).toEqual([
      "Studio Photographer",
      "Figma",
    ]);

    const software = cashflow.listCashflow({ month: "2026-12", category: "Software" });
    expect(software.activeCategory).toBe("Software");
    expect(software.items.map((item) => item.vendor)).toEqual(["Figma"]);
    expect(software.summary.expensesCents).toBe(89_500);

    const search = cashflow.listCashflow({ month: "2026-12", q: "ach-9" });
    expect(search.items.map((item) => item.vendor)).toEqual(["Studio Photographer"]);

    const january = cashflow.listCashflow({ month: "2027-01" });
    expect(january.summary.cashInCents).toBe(1_000);
    expect(january.summary.paymentCount).toBe(1);
    expect(january.summary.expensesCents).toBe(0);
    expect(january.items).toEqual([]);

    const invalidCategory = cashflow.listCashflow({ month: "2026-12", category: "Bogus" });
    expect(invalidCategory.activeCategory).toBeNull();
    expect(invalidCategory.items).toHaveLength(2);

    cashflow.updateExpense(figmaId, {
      spentOn: "2026-12-06",
      vendor: "Figma Inc",
      category: "Software",
      description: "Design seats",
      amountCents: 5_000,
      paymentMethod: "Card",
      reference: "Visa",
    });
    const updated = cashflow.listCashflow({ month: "2026-12" });
    expect(updated.summary.expensesCents).toBe(90_000);
    expect(updated.items.find((item) => item.id === figmaId)?.vendor).toBe("Figma Inc");

    cashflow.deleteExpense(figmaId);
    expect(cashflow.getExpense(figmaId)).toBeNull();
    expect(() => cashflow.deleteExpense(figmaId)).toThrow(/not found/i);
    expect(cashflow.listCashflow({ month: "2026-12" }).summary.expensesCents).toBe(85_000);
  });

  it("resolves months using the business timezone fallback", () => {
    expect(cashflow.resolveMonth("2026-12", "UTC")).toBe("2026-12");
    const fallback = cashflow.resolveMonth("not-a-month", "UTC");
    expect(fallback).toMatch(/^\d{4}-\d{2}$/);
    expect(cashflow.getCurrentMonth("UTC")).toMatch(/^\d{4}-\d{2}$/);
  });
});
