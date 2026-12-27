export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

export interface CustomerInput {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  billingAddress: string;
  notes: string;
}

export interface ServiceInput {
  name: string;
  description: string;
  unit: string;
  defaultUnitPriceCents: number;
  defaultTaxRateBps: number;
}

export interface SettingsInput {
  businessName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  taxId: string;
  currency: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  defaultTaxRateBps: number;
  paymentTermsDays: number;
  paymentTermsNotes: string;
  timezone: string;
}

export interface InvoiceDraftLineInput {
  serviceId: number | null;
  description: string;
  quantityMilli: number;
  unitPriceCents: number;
  taxRateBps: number;
}

export interface InvoiceDraftInput {
  customerId: number;
  issueDate: string;
  dueDate: string;
  notes: string;
  lines: InvoiceDraftLineInput[];
}

export type PaymentMethod =
  | "Bank transfer"
  | "Credit card"
  | "Cash"
  | "Check"
  | "Other";

export const PAYMENT_METHODS: PaymentMethod[] = [
  "Bank transfer",
  "Credit card",
  "Cash",
  "Check",
  "Other",
];

export interface PaymentInput {
  paidOn: string;
  amountCents: number;
  method: PaymentMethod;
  reference: string;
}

export const EXPENSE_CATEGORIES = [
  "Software",
  "Contractors",
  "Equipment",
  "Marketing",
  "Office",
  "Travel",
  "Meals",
  "Professional fees",
  "Taxes & fees",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_PAYMENT_METHODS = ["Card", "Bank transfer", "Cash", "Other"] as const;

export type ExpensePaymentMethod = (typeof EXPENSE_PAYMENT_METHODS)[number];

export interface ExpenseInput {
  spentOn: string;
  vendor: string;
  category: ExpenseCategory;
  description: string;
  amountCents: number;
  paymentMethod: ExpensePaymentMethod;
  reference: string;
}
