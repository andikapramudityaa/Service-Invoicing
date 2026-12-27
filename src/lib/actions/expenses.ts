"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { createExpense, deleteExpense, updateExpense } from "@/lib/cashflow";
import { DomainError } from "@/lib/errors";
import type { ActionResult, ExpenseInput } from "@/lib/types";
import {
  expenseSchema,
  fieldErrorsFromZod,
  firstZodError,
} from "@/lib/validation";

const AUTH_ERROR = "Your session has expired. Sign in again.";

function revalidateExpensePages() {
  revalidatePath("/cashflow");
}

export async function createExpenseAction(
  input: ExpenseInput,
): Promise<ActionResult<{ id: number }>> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    const id = createExpense(parsed.data as ExpenseInput);
    revalidateExpensePages();
    return { ok: true, data: { id }, message: "Expense added." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not add the expense. Please try again." };
  }
}

export async function updateExpenseAction(
  id: number,
  input: ExpenseInput,
): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Expense not found." };
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    updateExpense(id, parsed.data as ExpenseInput);
    revalidateExpensePages();
    return { ok: true, message: "Expense updated." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not update the expense. Please try again." };
  }
}

export async function deleteExpenseAction(id: number): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Expense not found." };
  try {
    deleteExpense(id);
    revalidateExpensePages();
    return { ok: true, message: "Expense deleted." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not delete the expense. Please try again." };
  }
}
