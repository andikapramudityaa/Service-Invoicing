import { z } from "zod";
import { DATE_ONLY_RE, isValidDateOnly } from "@/lib/format";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  PAYMENT_METHODS,
  type ExpenseCategory,
  type ExpensePaymentMethod,
} from "@/lib/types";

export const CURRENCIES = [
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "CAD", label: "CAD — Canadian Dollar" },
  { code: "AUD", label: "AUD — Australian Dollar" },
  { code: "SGD", label: "SGD — Singapore Dollar" },
  { code: "NZD", label: "NZD — New Zealand Dollar" },
] as const;

export const TIMEZONES = [
  { value: "UTC", label: "UTC" },
  { value: "America/Los_Angeles", label: "Los Angeles (Pacific)" },
  { value: "America/Denver", label: "Denver (Mountain)" },
  { value: "America/Chicago", label: "Chicago (Central)" },
  { value: "America/New_York", label: "New York (Eastern)" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Berlin", label: "Berlin" },
  { value: "Asia/Singapore", label: "Singapore" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Australia/Sydney", label: "Sydney" },
] as const;

export const PAYMENT_TERMS_OPTIONS = [
  { days: 0, label: "Due on receipt (Net 0)" },
  { days: 7, label: "Net 7" },
  { days: 14, label: "Net 14" },
  { days: 30, label: "Net 30" },
  { days: 45, label: "Net 45" },
  { days: 60, label: "Net 60" },
] as const;

export const SERVICE_UNITS = ["Hour", "Day", "Week", "Month", "Fixed fee", "Fixed project", "Each"] as const;

const optionalEmail = z.union([
  z.literal(""),
  z.string().trim().email("Enter a valid email address.").max(254, "Email is too long."),
]);

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Email is required.").max(254),
  password: z.string().min(1, "Password is required.").max(200),
});

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required.").max(120, "Name is too long."),
  contactName: z.string().trim().max(120, "Contact name is too long."),
  email: optionalEmail,
  phone: z.string().trim().max(40, "Phone number is too long."),
  billingAddress: z.string().trim().max(500, "Billing address is too long."),
  notes: z.string().trim().max(1000, "Notes are too long."),
});

export const serviceSchema = z.object({
  name: z.string().trim().min(1, "Service name is required.").max(120, "Name is too long."),
  description: z.string().trim().max(500, "Description is too long."),
  unit: z.string().trim().min(1, "Unit is required.").max(40, "Unit is too long."),
  defaultUnitPriceCents: z
    .number()
    .int("Enter a valid price.")
    .min(0, "Price cannot be negative.")
    .max(9_999_999_99, "Price is too large."),
  defaultTaxRateBps: z
    .number()
    .int()
    .min(0, "Tax rate cannot be negative.")
    .max(10000, "Tax rate cannot be more than 100%."),
});

const currencyCodes = CURRENCIES.map((c) => c.code) as [string, ...string[]];
const timezoneValues = TIMEZONES.map((c) => c.value) as [string, ...string[]];

export const settingsSchema = z.object({
  businessName: z.string().trim().min(1, "Business name is required.").max(120, "Business name is too long."),
  email: optionalEmail,
  phone: z.string().trim().max(40, "Phone number is too long."),
  addressLine1: z.string().trim().max(160, "Address is too long."),
  addressLine2: z.string().trim().max(160, "Address is too long."),
  city: z.string().trim().max(80, "City is too long."),
  region: z.string().trim().max(80, "State or region is too long."),
  postalCode: z.string().trim().max(24, "Postal code is too long."),
  taxId: z.string().trim().max(40, "Tax ID is too long."),
  currency: z.enum(currencyCodes, "Choose a supported currency."),
  invoicePrefix: z
    .string()
    .trim()
    .min(1, "Invoice prefix is required.")
    .max(12, "Prefix must be 12 characters or fewer.")
    .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers, and hyphens."),
  nextInvoiceNumber: z
    .number()
    .int("Enter a whole number.")
    .min(1, "Next number must be at least 1.")
    .max(9_999_999, "Next number is too large."),
  defaultTaxRateBps: z
    .number()
    .int()
    .min(0, "Tax rate cannot be negative.")
    .max(10000, "Tax rate cannot be more than 100%."),
  paymentTermsDays: z
    .number()
    .int()
    .min(0, "Payment terms cannot be negative.")
    .max(365, "Payment terms are too long."),
  paymentTermsNotes: z.string().trim().max(2000, "Default notes are too long."),
  timezone: z.enum(timezoneValues, "Choose a supported timezone."),
});

const dateOnly = z
  .string()
  .regex(DATE_ONLY_RE, "Enter a valid date.")
  .refine(isValidDateOnly, "Enter a valid date.");

export const invoiceDraftLineSchema = z.object({
  serviceId: z.number().int().positive().nullable(),
  description: z.string().trim().max(500, "Description is too long."),
  quantityMilli: z
    .number()
    .int("Quantity is invalid.")
    .min(1, "Quantity must be greater than zero.")
    .max(9_999_999_999, "Quantity is too large."),
  unitPriceCents: z
    .number()
    .int("Unit price is invalid.")
    .min(0, "Unit price cannot be negative.")
    .max(9_999_999_99, "Unit price is too large."),
  taxRateBps: z
    .number()
    .int("Tax rate is invalid.")
    .min(0, "Tax rate cannot be negative.")
    .max(10000, "Tax rate cannot be more than 100%."),
});

export const invoiceDraftSchema = z
  .object({
    customerId: z.number().int().positive("Choose a customer."),
    issueDate: dateOnly,
    dueDate: dateOnly,
    notes: z.string().trim().max(2000, "Notes are too long."),
    lines: z.array(invoiceDraftLineSchema).max(100, "An invoice can have at most 100 lines."),
  })
  .superRefine((value, ctx) => {
    if (value.dueDate < value.issueDate) {
      ctx.addIssue({
        code: "custom",
        message: "Due date cannot be before the issue date.",
        path: ["dueDate"],
      });
    }
  });

export const paymentSchema = z.object({
  paidOn: dateOnly,
  amountCents: z
    .number()
    .int("Enter a valid amount.")
    .positive("Payment amount must be greater than zero.")
    .max(9_999_999_99, "Payment amount is too large."),
  method: z.enum(PAYMENT_METHODS as [string, ...string[]], "Choose a payment method."),
  reference: z.string().trim().max(120, "Reference is too long."),
});

export const expenseSchema = z.object({
  spentOn: dateOnly,
  vendor: z
    .string()
    .trim()
    .min(1, "Payee or vendor is required.")
    .max(120, "Payee or vendor is too long."),
  category: z.enum(EXPENSE_CATEGORIES as unknown as [ExpenseCategory, ...ExpenseCategory[]]),
  description: z.string().trim().max(500, "Description is too long."),
  amountCents: z
    .number()
    .int("Enter a valid amount.")
    .positive("Amount must be greater than zero.")
    .max(9_999_999_99, "Amount is too large."),
  paymentMethod: z.enum(
    EXPENSE_PAYMENT_METHODS as unknown as [ExpensePaymentMethod, ...ExpensePaymentMethod[]],
  ),
  reference: z.string().trim().max(120, "Reference is too long."),
});

export const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(3, "Add a short reason for voiding this invoice.").max(500, "Reason is too long."),
});

export function fieldErrorsFromZod(error: z.ZodError): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}
