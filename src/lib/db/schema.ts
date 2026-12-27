import {
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export type InvoiceStatus = "draft" | "finalized" | "void";

export interface IssuerSnapshot {
  businessName: string;
  email: string;
  phone: string;
  addressLines: string[];
  taxId: string;
  currency: string;
  paymentTermsLabel: string;
  defaultNotes: string;
}

export interface CustomerSnapshot {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  billingAddress: string;
}

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  businessName: text("business_name").notNull().default(""),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  addressLine1: text("address_line_1").notNull().default(""),
  addressLine2: text("address_line_2").notNull().default(""),
  city: text("city").notNull().default(""),
  region: text("region").notNull().default(""),
  postalCode: text("postal_code").notNull().default(""),
  taxId: text("tax_id").notNull().default(""),
  currency: text("currency").notNull().default("USD"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV-"),
  nextInvoiceNumber: integer("next_invoice_number").notNull().default(1),
  defaultTaxRateBps: integer("default_tax_rate_bps").notNull().default(0),
  paymentTermsDays: integer("payment_terms_days").notNull().default(14),
  paymentTermsNotes: text("payment_terms_notes").notNull().default(""),
  timezone: text("timezone").notNull().default("UTC"),
  updatedAt: text("updated_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const customers = sqliteTable(
  "customers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    contactName: text("contact_name").notNull().default(""),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    billingAddress: text("billing_address").notNull().default(""),
    notes: text("notes").notNull().default(""),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text("updated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [index("customers_name_idx").on(table.name)],
);

export const services = sqliteTable(
  "services",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    unit: text("unit").notNull().default("Hour"),
    defaultUnitPriceCents: integer("default_unit_price_cents").notNull().default(0),
    defaultTaxRateBps: integer("default_tax_rate_bps").notNull().default(0),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text("updated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [index("services_name_idx").on(table.name)],
);

export const invoices = sqliteTable(
  "invoices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    number: text("number").unique(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    status: text("status").$type<InvoiceStatus>().notNull().default("draft"),
    issueDate: text("issue_date").notNull(),
    dueDate: text("due_date").notNull(),
    notes: text("notes").notNull().default(""),
    currency: text("currency").notNull().default("USD"),
    subtotalCents: integer("subtotal_cents").notNull().default(0),
    taxCents: integer("tax_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull().default(0),
    issuerSnapshot: text("issuer_snapshot", { mode: "json" }).$type<IssuerSnapshot>(),
    customerSnapshot: text("customer_snapshot", { mode: "json" }).$type<CustomerSnapshot>(),
    finalizedAt: text("finalized_at"),
    voidedAt: text("voided_at"),
    voidReason: text("void_reason"),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text("updated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [
    index("invoices_customer_id_idx").on(table.customerId),
    index("invoices_status_idx").on(table.status),
  ],
);

export const invoiceLines = sqliteTable(
  "invoice_lines",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    invoiceId: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    serviceId: integer("service_id").references(() => services.id, {
      onDelete: "set null",
    }),
    description: text("description").notNull(),
    quantityMilli: integer("quantity_milli").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    taxRateBps: integer("tax_rate_bps").notNull(),
    lineSubtotalCents: integer("line_subtotal_cents").notNull(),
    taxCents: integer("tax_cents").notNull(),
    lineTotalCents: integer("line_total_cents").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("invoice_lines_invoice_id_idx").on(table.invoiceId)],
);

export const payments = sqliteTable(
  "payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    invoiceId: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    paidOn: text("paid_on").notNull(),
    amountCents: integer("amount_cents").notNull(),
    method: text("method").notNull(),
    reference: text("reference").notNull().default(""),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [index("payments_invoice_id_idx").on(table.invoiceId)],
);

export const expenses = sqliteTable(
  "expenses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    spentOn: text("spent_on").notNull(),
    vendor: text("vendor").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull().default(""),
    amountCents: integer("amount_cents").notNull(),
    paymentMethod: text("payment_method").notNull(),
    reference: text("reference").notNull().default(""),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text("updated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [
    index("expenses_spent_on_idx").on(table.spentOn),
    index("expenses_category_idx").on(table.category),
  ],
);

export type SettingsRow = typeof settings.$inferSelect;
export type CustomerRow = typeof customers.$inferSelect;
export type ServiceRow = typeof services.$inferSelect;
export type InvoiceRow = typeof invoices.$inferSelect;
export type InvoiceLineRow = typeof invoiceLines.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;
export type ExpenseRow = typeof expenses.$inferSelect;
