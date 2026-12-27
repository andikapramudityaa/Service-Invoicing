import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { expenses, payments, type ExpenseRow } from "@/lib/db/schema";
import { DomainError } from "@/lib/errors";
import {
  formatMonthLabel,
  getTodayISO,
  isValidMonth,
  shiftMonth,
} from "@/lib/format";
import { getSettings } from "@/lib/settings";
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseInput,
  type ExpensePaymentMethod,
} from "@/lib/types";

export interface ExpenseListItem {
  id: number;
  spentOn: string;
  vendor: string;
  category: ExpenseCategory;
  description: string;
  amountCents: number;
  paymentMethod: ExpensePaymentMethod;
  reference: string;
  createdAt: string;
  updatedAt: string;
}

export interface CashflowSummary {
  cashInCents: number;
  paymentCount: number;
  expensesCents: number;
  expenseCount: number;
  netCents: number;
}

export interface CashflowView {
  month: string;
  currentMonth: string;
  prevMonth: string;
  nextMonth: string;
  monthLabel: string;
  isCurrentMonth: boolean;
  activeCategory: ExpenseCategory | null;
  summary: CashflowSummary;
  items: ExpenseListItem[];
  currency: string;
  timezone: string;
}

function toExpenseItem(row: ExpenseRow): ExpenseListItem {
  return {
    id: row.id,
    spentOn: row.spentOn,
    vendor: row.vendor,
    category: row.category as ExpenseCategory,
    description: row.description,
    amountCents: row.amountCents,
    paymentMethod: row.paymentMethod as ExpensePaymentMethod,
    reference: row.reference,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function getCurrentMonth(timezone: string): string {
  return getTodayISO(timezone).slice(0, 7);
}

export function resolveMonth(value: string | string[] | undefined, timezone: string): string {
  const raw = (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  return isValidMonth(raw) ? raw : getCurrentMonth(timezone);
}

export function listCashflow(
  options: { month?: string; category?: string; q?: string } = {},
): CashflowView {
  const db = getDb();
  const appSettings = getSettings();
  const currentMonth = getCurrentMonth(appSettings.timezone);
  const month =
    options.month && isValidMonth(options.month) ? options.month : currentMonth;
  const activeCategory =
    EXPENSE_CATEGORIES.find((category) => category === options.category) ?? null;
  const query = (options.q ?? "").trim().toLowerCase();

  const paymentRows = db
    .select({ amountCents: payments.amountCents, paidOn: payments.paidOn })
    .from(payments)
    .all();
  const monthPayments = paymentRows.filter((payment) => payment.paidOn.startsWith(month));
  const cashInCents = monthPayments.reduce((sum, payment) => sum + payment.amountCents, 0);

  const expenseRows = db
    .select()
    .from(expenses)
    .orderBy(desc(expenses.spentOn), desc(expenses.id))
    .all();
  const monthExpenses = expenseRows.filter((expense) => expense.spentOn.startsWith(month));
  const expensesCents = monthExpenses.reduce((sum, expense) => sum + expense.amountCents, 0);

  const items = monthExpenses
    .map(toExpenseItem)
    .filter((expense) => {
      if (activeCategory && expense.category !== activeCategory) return false;
      if (!query) return true;
      return `${expense.vendor} ${expense.description} ${expense.category} ${expense.paymentMethod} ${expense.reference}`
        .toLowerCase()
        .includes(query);
    });

  return {
    month,
    currentMonth,
    prevMonth: shiftMonth(month, -1),
    nextMonth: shiftMonth(month, 1),
    monthLabel: formatMonthLabel(month),
    isCurrentMonth: month === currentMonth,
    activeCategory,
    summary: {
      cashInCents,
      paymentCount: monthPayments.length,
      expensesCents,
      expenseCount: monthExpenses.length,
      netCents: cashInCents - expensesCents,
    },
    items,
    currency: appSettings.currency,
    timezone: appSettings.timezone,
  };
}

export function getExpense(id: number): ExpenseRow | null {
  const db = getDb();
  return db.select().from(expenses).where(eq(expenses.id, id)).get() ?? null;
}

export function createExpense(input: ExpenseInput): number {
  const db = getDb();
  const now = new Date().toISOString();
  const inserted = db
    .insert(expenses)
    .values({
      ...input,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: expenses.id })
    .get();
  return inserted.id;
}

export function updateExpense(id: number, input: ExpenseInput): void {
  const existing = getExpense(id);
  if (!existing) throw new DomainError("Expense not found.");
  getDb()
    .update(expenses)
    .set({ ...input, updatedAt: new Date().toISOString() })
    .where(eq(expenses.id, id))
    .run();
}

export function deleteExpense(id: number): void {
  const existing = getExpense(id);
  if (!existing) throw new DomainError("Expense not found.");
  getDb().delete(expenses).where(eq(expenses.id, id)).run();
}
