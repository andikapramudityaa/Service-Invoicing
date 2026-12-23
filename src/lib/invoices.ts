import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  customers,
  invoiceLines,
  invoices,
  payments,
  settings,
  type InvoiceStatus,
  type IssuerSnapshot,
  type CustomerSnapshot,
} from "@/lib/db/schema";
import {
  calculateInvoice,
  derivePaymentStatus,
  sumPayments,
  type PaymentStatus,
} from "@/lib/calculations";
import { DomainError } from "@/lib/errors";
import {
  formatMoney,
  getTodayISO,
  isValidDateOnly,
} from "@/lib/format";
import {
  buildCustomerSnapshot,
  buildIssuerSnapshot,
  getSettings,
} from "@/lib/settings";
import type { InvoiceDraftInput, PaymentInput } from "@/lib/types";

export type InvoiceFilter =
  | "all"
  | "unpaid"
  | "partial"
  | "overdue"
  | "paid"
  | "draft"
  | "void";

export interface InvoiceListItem {
  id: number;
  number: string | null;
  customerId: number;
  customerName: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  currency: string;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  paymentStatus: PaymentStatus | null;
  overdue: boolean;
  createdAt: string;
  finalizedAt: string | null;
}

export interface InvoiceSummary {
  outstandingCents: number;
  openCount: number;
  overdueCents: number;
  overdueCount: number;
  paidThisMonthCents: number;
  settledThisMonthCount: number;
}

export interface InvoiceListView {
  items: InvoiceListItem[];
  summary: InvoiceSummary;
  currency: string;
  timezone: string;
}

export interface InvoiceLineView {
  id: number;
  serviceId: number | null;
  description: string;
  quantityMilli: number;
  unitPriceCents: number;
  taxRateBps: number;
  lineSubtotalCents: number;
  lineTaxCents: number;
  lineTotalCents: number;
  sortOrder: number;
}

export interface PaymentView {
  id: number;
  paidOn: string;
  amountCents: number;
  method: string;
  reference: string;
  createdAt: string;
}

export interface TaxRow {
  taxRateBps: number;
  taxableCents: number;
  taxCents: number;
}

export interface InvoiceDetail {
  id: number;
  number: string | null;
  customerId: number;
  customerName: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  notes: string;
  currency: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  paymentStatus: PaymentStatus | null;
  overdue: boolean;
  daysUntilDue: number;
  taxBreakdown: TaxRow[];
  lines: InvoiceLineView[];
  payments: PaymentView[];
  issuerSnapshot: IssuerSnapshot | null;
  customerSnapshot: CustomerSnapshot | null;
  finalizedAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
}

function daysBetween(fromISO: string, toISO: string): number {
  const from = Date.parse(`${fromISO}T00:00:00Z`);
  const to = Date.parse(`${toISO}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

function taxBreakdown(lines: { taxRateBps: number; lineSubtotalCents: number; lineTaxCents: number }[]): TaxRow[] {
  const grouped = new Map<number, TaxRow>();
  for (const line of lines) {
    const row = grouped.get(line.taxRateBps) ?? {
      taxRateBps: line.taxRateBps,
      taxableCents: 0,
      taxCents: 0,
    };
    row.taxableCents += line.lineSubtotalCents;
    row.taxCents += line.lineTaxCents;
    grouped.set(line.taxRateBps, row);
  }
  return [...grouped.values()].sort((a, b) => b.taxRateBps - a.taxRateBps);
}

function deriveOverdue(status: InvoiceStatus, balance: number, dueDate: string, today: string): boolean {
  return status === "finalized" && balance > 0 && dueDate < today;
}

function paymentStatusFor(status: InvoiceStatus, totalCents: number, paidCents: number): PaymentStatus | null {
  if (status !== "finalized") return null;
  return derivePaymentStatus(totalCents, paidCents);
}

export function listInvoices(options: { q?: string; status?: InvoiceFilter } = {}): InvoiceListView {
  const db = getDb();
  const appSettings = getSettings();
  const today = getTodayISO(appSettings.timezone);
  const monthPrefix = today.slice(0, 7);

  const rows = db
    .select({ invoice: invoices, customerName: customers.name })
    .from(invoices)
    .innerJoin(customers, eq(invoices.customerId, customers.id))
    .orderBy(desc(invoices.createdAt), desc(invoices.id))
    .all();

  const paymentRows = db
    .select({
      invoiceId: payments.invoiceId,
      amountCents: payments.amountCents,
      paidOn: payments.paidOn,
    })
    .from(payments)
    .all();

  const paymentsByInvoice = new Map<number, { amountCents: number; paidOn: string }[]>();
  for (const row of paymentRows) {
    const list = paymentsByInvoice.get(row.invoiceId) ?? [];
    list.push({ amountCents: row.amountCents, paidOn: row.paidOn });
    paymentsByInvoice.set(row.invoiceId, list);
  }

  const items: InvoiceListItem[] = rows.map(({ invoice, customerName }) => {
    const invoicePayments = paymentsByInvoice.get(invoice.id) ?? [];
    const paidCents = sumPayments(invoicePayments);
    const balanceCents = invoice.totalCents - paidCents;
    return {
      id: invoice.id,
      number: invoice.number,
      customerId: invoice.customerId,
      customerName:
        invoice.status !== "draft" && invoice.customerSnapshot?.name
          ? invoice.customerSnapshot.name
          : customerName,
      status: invoice.status,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      currency: invoice.currency,
      totalCents: invoice.totalCents,
      paidCents,
      balanceCents,
      paymentStatus: paymentStatusFor(invoice.status, invoice.totalCents, paidCents),
      overdue: deriveOverdue(invoice.status, balanceCents, invoice.dueDate, today),
      createdAt: invoice.createdAt,
      finalizedAt: invoice.finalizedAt,
    };
  });

  const finalized = items.filter((item) => item.status === "finalized");
  const open = finalized.filter((item) => item.balanceCents > 0);
  const overdue = open.filter((item) => item.overdue);

  let paidThisMonthCents = 0;
  const settledThisMonth = new Set<number>();
  for (const [invoiceId, invoicePayments] of paymentsByInvoice.entries()) {
    const invoice = items.find((item) => item.id === invoiceId);
    if (!invoice || invoice.status !== "finalized") continue;
    let hasPaymentThisMonth = false;
    for (const payment of invoicePayments) {
      if (payment.paidOn.startsWith(monthPrefix)) {
        paidThisMonthCents += payment.amountCents;
        hasPaymentThisMonth = true;
      }
    }
    if (hasPaymentThisMonth && invoice.balanceCents <= 0) {
      settledThisMonth.add(invoiceId);
    }
  }

  const summary: InvoiceSummary = {
    outstandingCents: open.reduce((sum, item) => sum + item.balanceCents, 0),
    openCount: open.length,
    overdueCents: overdue.reduce((sum, item) => sum + item.balanceCents, 0),
    overdueCount: overdue.length,
    paidThisMonthCents,
    settledThisMonthCount: settledThisMonth.size,
  };

  const query = (options.q ?? "").trim().toLowerCase();
  const filter = options.status ?? "all";

  const filtered = items.filter((item) => {
    if (query) {
      const haystack = `${item.number ?? ""} ${item.customerName}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    switch (filter) {
      case "unpaid":
        return item.status === "finalized" && item.paymentStatus === "unpaid";
      case "partial":
        return item.status === "finalized" && item.paymentStatus === "partial";
      case "overdue":
        return item.overdue;
      case "paid":
        return item.status === "finalized" && item.paymentStatus === "paid";
      case "draft":
        return item.status === "draft";
      case "void":
        return item.status === "void";
      default:
        return true;
    }
  });

  return {
    items: filtered,
    summary,
    currency: appSettings.currency,
    timezone: appSettings.timezone,
  };
}

export function getInvoiceDetail(id: number): InvoiceDetail | null {
  const db = getDb();
  const row = db
    .select({ invoice: invoices, customerName: customers.name })
    .from(invoices)
    .innerJoin(customers, eq(invoices.customerId, customers.id))
    .where(eq(invoices.id, id))
    .get();
  if (!row) return null;

  const { invoice, customerName } = row;
  const lineRows = db
    .select()
    .from(invoiceLines)
    .where(eq(invoiceLines.invoiceId, id))
    .orderBy(invoiceLines.sortOrder, invoiceLines.id)
    .all();
  const paymentRows = db
    .select()
    .from(payments)
    .where(eq(payments.invoiceId, id))
    .orderBy(desc(payments.paidOn), desc(payments.id))
    .all();

  const lines: InvoiceLineView[] = lineRows.map((line) => ({
    id: line.id,
    serviceId: line.serviceId,
    description: line.description,
    quantityMilli: line.quantityMilli,
    unitPriceCents: line.unitPriceCents,
    taxRateBps: line.taxRateBps,
    lineSubtotalCents: line.lineSubtotalCents,
    lineTaxCents: line.taxCents,
    lineTotalCents: line.lineTotalCents,
    sortOrder: line.sortOrder,
  }));
  const invoicePayments: PaymentView[] = paymentRows.map((payment) => ({
    id: payment.id,
    paidOn: payment.paidOn,
    amountCents: payment.amountCents,
    method: payment.method,
    reference: payment.reference,
    createdAt: payment.createdAt,
  }));

  const appSettings = getSettings();
  const today = getTodayISO(appSettings.timezone);
  const paidCents = sumPayments(invoicePayments);
  const balanceCents = invoice.totalCents - paidCents;

  return {
    id: invoice.id,
    number: invoice.number,
    customerId: invoice.customerId,
    customerName,
    status: invoice.status,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    notes: invoice.notes,
    currency: invoice.currency,
    subtotalCents: invoice.subtotalCents,
    taxCents: invoice.taxCents,
    totalCents: invoice.totalCents,
    paidCents,
    balanceCents,
    paymentStatus: paymentStatusFor(invoice.status, invoice.totalCents, paidCents),
    overdue: deriveOverdue(invoice.status, balanceCents, invoice.dueDate, today),
    daysUntilDue: daysBetween(today, invoice.dueDate),
    taxBreakdown: taxBreakdown(lines),
    lines,
    payments: invoicePayments,
    issuerSnapshot: invoice.issuerSnapshot,
    customerSnapshot: invoice.customerSnapshot,
    finalizedAt: invoice.finalizedAt,
    voidedAt: invoice.voidedAt,
    voidReason: invoice.voidReason,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}

function validateDraftForSave(draft: InvoiceDraftInput): void {
  if (!isValidDateOnly(draft.issueDate) || !isValidDateOnly(draft.dueDate)) {
    throw new DomainError("Enter a valid issue date and due date.");
  }
  if (draft.dueDate < draft.issueDate) {
    throw new DomainError("Due date cannot be before the issue date.");
  }
}

export function saveDraft(id: number | null, draft: InvoiceDraftInput): number {
  validateDraftForSave(draft);
  const db = getDb();
  getSettings();
  const totals = calculateInvoice(draft.lines);

  return db.transaction((tx) => {
    const currentSettings = tx.select().from(settings).where(eq(settings.id, 1)).get();
    if (!currentSettings) throw new DomainError("Settings are not initialized.");
    const customer = tx.select().from(customers).where(eq(customers.id, draft.customerId)).get();
    if (!customer) throw new DomainError("Choose a customer for this invoice.");

    const now = new Date().toISOString();
    let invoiceId = id;
    let previousCustomerId: number | null = null;

    if (invoiceId === null) {
      if (customer.archived) throw new DomainError("This customer is archived. Choose an active customer.");
      const inserted = tx
        .insert(invoices)
        .values({
          customerId: draft.customerId,
          status: "draft",
          issueDate: draft.issueDate,
          dueDate: draft.dueDate,
          notes: draft.notes,
          currency: currentSettings.currency,
          subtotalCents: totals.subtotalCents,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: invoices.id })
        .get();
      invoiceId = inserted.id;
    } else {
      const existing = tx.select().from(invoices).where(eq(invoices.id, invoiceId)).get();
      if (!existing) throw new DomainError("Invoice not found.");
      if (existing.status !== "draft") {
        throw new DomainError("Finalized invoices are locked. Void this invoice and create a new one to make changes.");
      }
      previousCustomerId = existing.customerId;
      if (customer.archived && draft.customerId !== previousCustomerId) {
        throw new DomainError("This customer is archived. Choose an active customer.");
      }
      tx.update(invoices)
        .set({
          customerId: draft.customerId,
          issueDate: draft.issueDate,
          dueDate: draft.dueDate,
          notes: draft.notes,
          subtotalCents: totals.subtotalCents,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          updatedAt: now,
        })
        .where(eq(invoices.id, invoiceId))
        .run();
      tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId)).run();
    }

    if (totals.lines.length > 0) {
      tx.insert(invoiceLines)
        .values(
          totals.lines.map((line, index) => {
            const input = draft.lines[index];
            return {
              invoiceId: invoiceId!,
              serviceId: input.serviceId,
              description: input.description,
              quantityMilli: input.quantityMilli,
              unitPriceCents: input.unitPriceCents,
              taxRateBps: input.taxRateBps,
              lineSubtotalCents: line.lineSubtotalCents,
              taxCents: line.taxCents,
              lineTotalCents: line.lineTotalCents,
              sortOrder: index,
            };
          }),
        )
        .run();
    }

    return invoiceId!;
  });
}

export function finalizeDraft(id: number | null, draft: InvoiceDraftInput): { id: number; number: string } {
  validateDraftForSave(draft);
  const db = getDb();
  getSettings();

  if (draft.lines.length === 0) {
    throw new DomainError("Add at least one line item before finalizing.");
  }
  if (draft.lines.some((line) => line.description.trim().length === 0)) {
    throw new DomainError("Every line item needs a description before finalizing.");
  }

  const totals = calculateInvoice(draft.lines);

  return db.transaction((tx) => {
    const currentSettings = tx.select().from(settings).where(eq(settings.id, 1)).get();
    if (!currentSettings) throw new DomainError("Settings are not initialized.");
    if (!currentSettings.businessName.trim()) {
      throw new DomainError("Add your business details in Settings before finalizing an invoice.");
    }

    const customer = tx.select().from(customers).where(eq(customers.id, draft.customerId)).get();
    if (!customer) throw new DomainError("Choose a customer for this invoice.");

    const now = new Date().toISOString();
    let invoiceId = id;

    if (invoiceId === null) {
      if (customer.archived) throw new DomainError("This customer is archived. Choose an active customer.");
      const inserted = tx
        .insert(invoices)
        .values({
          customerId: draft.customerId,
          status: "draft",
          issueDate: draft.issueDate,
          dueDate: draft.dueDate,
          notes: draft.notes,
          currency: currentSettings.currency,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: invoices.id })
        .get();
      invoiceId = inserted.id;
    } else {
      const existing = tx.select().from(invoices).where(eq(invoices.id, invoiceId)).get();
      if (!existing) throw new DomainError("Invoice not found.");
      if (existing.status !== "draft") {
        throw new DomainError("Only draft invoices can be finalized.");
      }
      tx.update(invoices)
        .set({
          customerId: draft.customerId,
          issueDate: draft.issueDate,
          dueDate: draft.dueDate,
          notes: draft.notes,
          updatedAt: now,
        })
        .where(eq(invoices.id, invoiceId))
        .run();
      tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId)).run();
    }

    tx.insert(invoiceLines)
      .values(
        totals.lines.map((line, index) => ({
          invoiceId: invoiceId!,
          serviceId: draft.lines[index].serviceId,
          description: draft.lines[index].description,
          quantityMilli: line.quantityMilli,
          unitPriceCents: line.unitPriceCents,
          taxRateBps: line.taxRateBps,
          lineSubtotalCents: line.lineSubtotalCents,
          taxCents: line.taxCents,
          lineTotalCents: line.lineTotalCents,
          sortOrder: index,
        })),
      )
      .run();

    let sequence = currentSettings.nextInvoiceNumber;
    let invoiceNumber: string | null = null;
    for (let attempts = 0; attempts < 10000; attempts += 1) {
      const candidate = `${currentSettings.invoicePrefix}${String(sequence).padStart(4, "0")}`;
      const existing = tx.select({ id: invoices.id }).from(invoices).where(eq(invoices.number, candidate)).get();
      if (!existing) {
        invoiceNumber = candidate;
        break;
      }
      sequence += 1;
    }
    if (!invoiceNumber) {
      throw new DomainError("Unable to allocate an invoice number. Check your invoice prefix and next number.");
    }

    tx.update(settings)
      .set({ nextInvoiceNumber: sequence + 1, updatedAt: now })
      .where(eq(settings.id, 1))
      .run();

    tx.update(invoices)
      .set({
        number: invoiceNumber,
        status: "finalized",
        currency: currentSettings.currency,
        subtotalCents: totals.subtotalCents,
        taxCents: totals.taxCents,
        totalCents: totals.totalCents,
        issuerSnapshot: buildIssuerSnapshot(currentSettings),
        customerSnapshot: buildCustomerSnapshot(customer),
        finalizedAt: now,
        updatedAt: now,
      })
      .where(eq(invoices.id, invoiceId!))
      .run();

    return { id: invoiceId!, number: invoiceNumber };
  });
}

export function deleteDraft(id: number): void {
  const db = getDb();
  const existing = db.select().from(invoices).where(eq(invoices.id, id)).get();
  if (!existing) throw new DomainError("Invoice not found.");
  if (existing.status !== "draft") {
    throw new DomainError("Finalized invoices cannot be deleted. Void the invoice instead.");
  }
  db.delete(invoices).where(eq(invoices.id, id)).run();
}

export function voidInvoice(id: number, reason: string): void {
  const db = getDb();
  db.transaction((tx) => {
    const invoice = tx.select().from(invoices).where(eq(invoices.id, id)).get();
    if (!invoice) throw new DomainError("Invoice not found.");
    if (invoice.status !== "finalized") {
      throw new DomainError(
        invoice.status === "draft"
          ? "Drafts can be deleted instead of voided."
          : "This invoice is already void.",
      );
    }
    const paymentRows = tx.select({ id: payments.id }).from(payments).where(eq(payments.invoiceId, id)).all();
    if (paymentRows.length > 0) {
      throw new DomainError("Remove all recorded payments before voiding this invoice.");
    }
    const now = new Date().toISOString();
    tx.update(invoices)
      .set({ status: "void", voidedAt: now, voidReason: reason, updatedAt: now })
      .where(eq(invoices.id, id))
      .run();
  });
}

export function recordPayment(invoiceId: number, input: PaymentInput): void {
  const db = getDb();
  db.transaction((tx) => {
    const invoice = tx.select().from(invoices).where(eq(invoices.id, invoiceId)).get();
    if (!invoice) throw new DomainError("Invoice not found.");
    if (invoice.status !== "finalized") {
      throw new DomainError(
        invoice.status === "draft"
          ? "Finalize the invoice before recording payments."
          : "Voided invoices cannot accept payments.",
      );
    }
    if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
      throw new DomainError("Payment amount must be greater than zero.");
    }
    const existing = tx
      .select({ amountCents: payments.amountCents })
      .from(payments)
      .where(eq(payments.invoiceId, invoiceId))
      .all();
    const balance = invoice.totalCents - sumPayments(existing);
    if (balance <= 0) throw new DomainError("This invoice is already paid in full.");
    if (input.amountCents > balance) {
      throw new DomainError(
        `Payment exceeds the remaining balance of ${formatMoney(balance, invoice.currency)}.`,
      );
    }
    tx.insert(payments)
      .values({
        invoiceId,
        paidOn: input.paidOn,
        amountCents: input.amountCents,
        method: input.method,
        reference: input.reference,
        createdAt: new Date().toISOString(),
      })
      .run();
  });
}

export function deletePayment(paymentId: number): void {
  const db = getDb();
  db.transaction((tx) => {
    const payment = tx.select().from(payments).where(eq(payments.id, paymentId)).get();
    if (!payment) throw new DomainError("Payment not found.");
    const invoice = tx.select().from(invoices).where(eq(invoices.id, payment.invoiceId)).get();
    if (!invoice) throw new DomainError("Invoice not found.");
    if (invoice.status !== "finalized") {
      throw new DomainError("Payments can only be removed from finalized invoices.");
    }
    tx.delete(payments).where(eq(payments.id, paymentId)).run();
  });
}

export function listCustomerInvoices(customerId: number): InvoiceListItem[] {
  const view = listInvoices({ status: "all" });
  return view.items.filter((item) => item.customerId === customerId);
}

export function invoiceIdExists(id: number): boolean {
  const db = getDb();
  return Boolean(db.select({ id: invoices.id }).from(invoices).where(eq(invoices.id, id)).get());
}

export function deleteInvoicesForSeed(): void {
  const db = getDb();
  db.delete(payments).run();
  db.delete(invoiceLines).run();
  db.delete(invoices).run();
}

export function customerIdsWithInvoices(ids: number[]): Set<number> {
  if (ids.length === 0) return new Set();
  const db = getDb();
  const rows = db
    .select({ customerId: invoices.customerId })
    .from(invoices)
    .where(inArray(invoices.customerId, ids))
    .groupBy(invoices.customerId)
    .all();
  return new Set(rows.map((row) => row.customerId));
}

export function nextInvoiceNumberPreview(): string {
  const row = getSettings();
  return `${row.invoicePrefix}${String(row.nextInvoiceNumber).padStart(4, "0")}`;
}
