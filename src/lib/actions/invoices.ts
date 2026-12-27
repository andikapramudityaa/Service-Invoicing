"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import {
  deleteDraft,
  deletePayment,
  finalizeDraft,
  recordPayment,
  saveDraft,
  voidInvoice,
} from "@/lib/invoices";
import type {
  ActionResult,
  InvoiceDraftInput,
  PaymentInput,
} from "@/lib/types";
import {
  fieldErrorsFromZod,
  firstZodError,
  invoiceDraftSchema,
  paymentSchema,
  voidInvoiceSchema,
} from "@/lib/validation";

const AUTH_ERROR = "Your session has expired. Sign in again.";

function revalidateInvoicePages(invoiceId?: number) {
  revalidatePath("/invoices");
  revalidatePath("/");
  revalidatePath("/cashflow");
  if (invoiceId) revalidatePath(`/invoices/${invoiceId}`);
}

export async function saveDraftAction(input: {
  id: number | null;
  draft: InvoiceDraftInput;
}): Promise<ActionResult<{ id: number }>> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  const parsed = invoiceDraftSchema.safeParse(input.draft);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  if (input.id !== null && (!Number.isInteger(input.id) || input.id <= 0)) {
    return { ok: false, error: "Invoice not found." };
  }
  try {
    const id = saveDraft(input.id, parsed.data);
    revalidateInvoicePages(id);
    return { ok: true, data: { id }, message: "Draft saved." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not save the draft. Please try again." };
  }
}

export async function finalizeInvoiceAction(input: {
  id: number | null;
  draft: InvoiceDraftInput;
}): Promise<ActionResult<{ id: number; number: string }>> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  const parsed = invoiceDraftSchema.safeParse(input.draft);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  if (input.id !== null && (!Number.isInteger(input.id) || input.id <= 0)) {
    return { ok: false, error: "Invoice not found." };
  }
  try {
    const result = finalizeDraft(input.id, parsed.data);
    revalidateInvoicePages(result.id);
    revalidatePath("/customers");
    return { ok: true, data: result, message: `Invoice ${result.number} finalized.` };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not finalize the invoice. Please try again." };
  }
}

export async function deleteDraftAction(input: { id: number }): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(input.id) || input.id <= 0) return { ok: false, error: "Invoice not found." };
  try {
    deleteDraft(input.id);
    revalidateInvoicePages(input.id);
    revalidatePath("/customers");
    return { ok: true, message: "Draft deleted." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not delete the draft. Please try again." };
  }
}

export async function voidInvoiceAction(input: {
  id: number;
  reason: string;
}): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(input.id) || input.id <= 0) return { ok: false, error: "Invoice not found." };
  const parsed = voidInvoiceSchema.safeParse({ reason: input.reason });
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    voidInvoice(input.id, parsed.data.reason);
    revalidateInvoicePages(input.id);
    revalidatePath("/customers");
    return { ok: true, message: "Invoice voided." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not void the invoice. Please try again." };
  }
}

export async function recordPaymentAction(input: {
  invoiceId: number;
  payment: PaymentInput;
}): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(input.invoiceId) || input.invoiceId <= 0) {
    return { ok: false, error: "Invoice not found." };
  }
  const parsed = paymentSchema.safeParse(input.payment);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstZodError(parsed.error),
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  try {
    recordPayment(input.invoiceId, parsed.data as PaymentInput);
    revalidateInvoicePages(input.invoiceId);
    revalidatePath("/customers");
    return { ok: true, message: "Payment recorded." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not record the payment. Please try again." };
  }
}

export async function deletePaymentAction(input: {
  id: number;
  invoiceId: number;
}): Promise<ActionResult> {
  if (!(await getSession())) return { ok: false, error: AUTH_ERROR };
  if (!Number.isInteger(input.id) || input.id <= 0) return { ok: false, error: "Payment not found." };
  try {
    deletePayment(input.id);
    revalidateInvoicePages(input.invoiceId);
    revalidatePath("/customers");
    return { ok: true, message: "Payment removed." };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Could not remove the payment. Please try again." };
  }
}
