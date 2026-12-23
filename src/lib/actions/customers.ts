"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { customerHasInvoices, getCustomer } from "@/lib/customers";
import { customerSchema, fieldErrorsFromZod, firstZodError } from "@/lib/validation";
import { getDb } from "@/lib/db";
import { customers } from "@/lib/db/schema";
import { DomainError } from "@/lib/errors";
import type { ActionResult, CustomerInput } from "@/lib/types";

const AUTH_ERROR = "Your session has expired. Sign in again.";

function freshPath(id?: number) {
  revalidatePath("/customers");
  revalidatePath("/invoices");
  if (id) revalidatePath(`/customers/${id}`);
}

export async function createCustomerAction(input: CustomerInput): Promise<ActionResult<{ id: number }>> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    const db = getDb();
    const now = new Date().toISOString();
    const inserted = db
      .insert(customers)
      .values({
        ...parsed.data,
        archived: false,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: customers.id })
      .get();
    freshPath(inserted.id);
    return { ok: true, data: { id: inserted.id }, message: "Customer created." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not create the customer. Please try again." };
  }
}

export async function updateCustomerAction(
  id: number,
  input: CustomerInput,
): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Customer not found." };
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    const db = getDb();
    const existing = getCustomer(id);
    if (!existing) return { ok: false, error: "Customer not found." };
    db.update(customers)
      .set({ ...parsed.data, updatedAt: new Date().toISOString() })
      .where(eq(customers.id, id))
      .run();
    freshPath(id);
    return { ok: true, message: "Customer updated." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not update the customer. Please try again." };
  }
}

export async function setCustomerArchivedAction(id: number, archived: boolean): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Customer not found." };
  try {
    const existing = getCustomer(id);
    if (!existing) return { ok: false, error: "Customer not found." };
    getDb()
      .update(customers)
      .set({ archived, updatedAt: new Date().toISOString() })
      .where(eq(customers.id, id))
      .run();
    freshPath(id);
    return { ok: true, message: archived ? "Customer archived." : "Customer restored." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not update the customer. Please try again." };
  }
}

export async function deleteCustomerAction(id: number): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Customer not found." };
  try {
    const existing = getCustomer(id);
    if (!existing) return { ok: false, error: "Customer not found." };
    if (customerHasInvoices(id)) {
      throw new DomainError("This customer has invoices and cannot be deleted. Archive it instead.");
    }
    getDb().delete(customers).where(eq(customers.id, id)).run();
    freshPath();
    revalidatePath(`/customers/${id}`);
    return { ok: true, message: "Customer deleted." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not delete the customer. Please try again." };
  }
}
