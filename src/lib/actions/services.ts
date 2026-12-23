"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { getService, serviceHasInvoiceLines } from "@/lib/customers";
import { getDb } from "@/lib/db";
import { services } from "@/lib/db/schema";
import { DomainError } from "@/lib/errors";
import type { ActionResult, ServiceInput } from "@/lib/types";
import { fieldErrorsFromZod, firstZodError, serviceSchema } from "@/lib/validation";

const AUTH_ERROR = "Your session has expired. Sign in again.";

function freshPath(id?: number) {
  revalidatePath("/services");
  revalidatePath("/invoices");
  if (id) revalidatePath(`/services/${id}`);
}

export async function createServiceAction(input: ServiceInput): Promise<ActionResult<{ id: number }>> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    const now = new Date().toISOString();
    const inserted = getDb()
      .insert(services)
      .values({ ...parsed.data, archived: false, createdAt: now, updatedAt: now })
      .returning({ id: services.id })
      .get();
    freshPath(inserted.id);
    return { ok: true, data: { id: inserted.id }, message: "Service created." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not create the service. Please try again." };
  }
}

export async function updateServiceAction(id: number, input: ServiceInput): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Service not found." };
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    const existing = getService(id);
    if (!existing) return { ok: false, error: "Service not found." };
    getDb()
      .update(services)
      .set({ ...parsed.data, updatedAt: new Date().toISOString() })
      .where(eq(services.id, id))
      .run();
    freshPath(id);
    return { ok: true, message: "Service updated." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not update the service. Please try again." };
  }
}

export async function setServiceArchivedAction(id: number, archived: boolean): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Service not found." };
  try {
    const existing = getService(id);
    if (!existing) return { ok: false, error: "Service not found." };
    getDb()
      .update(services)
      .set({ archived, updatedAt: new Date().toISOString() })
      .where(eq(services.id, id))
      .run();
    freshPath(id);
    return { ok: true, message: archived ? "Service archived." : "Service restored." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not update the service. Please try again." };
  }
}

export async function deleteServiceAction(id: number): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Service not found." };
  try {
    const existing = getService(id);
    if (!existing) return { ok: false, error: "Service not found." };
    if (serviceHasInvoiceLines(id)) {
      throw new DomainError("This service is used on invoices and cannot be deleted. Archive it instead.");
    }
    getDb().delete(services).where(eq(services.id, id)).run();
    freshPath();
    revalidatePath(`/services/${id}`);
    return { ok: true, message: "Service deleted." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not delete the service. Please try again." };
  }
}
