import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  customers,
  expenses,
  invoiceLines,
  invoices,
  payments,
  services,
} from "@/lib/db/schema";
import { getSettings, updateSettings } from "@/lib/settings";
import { finalizeDraft, recordPayment } from "@/lib/invoices";
import { addDaysISO, getTodayISO } from "@/lib/format";

function require<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Seed failed: missing ${label}`);
  return value;
}

async function seed() {
  const db = getDb();

  db.delete(payments).run();
  db.delete(expenses).run();
  db.delete(invoiceLines).run();
  db.delete(invoices).run();
  db.delete(services).run();
  db.delete(customers).run();

  getSettings();
  const settings = updateSettings({
    businessName: "Northstar Studio",
    email: "billing@northstar.studio",
    phone: "(503) 555-0100",
    addressLine1: "412 Alder Street",
    addressLine2: "Suite 200",
    city: "Portland",
    region: "OR",
    postalCode: "97204",
    taxId: "US-EIN 82-1234567",
    currency: "USD",
    invoicePrefix: "INV-",
    nextInvoiceNumber: 7,
    defaultTaxRateBps: 825,
    paymentTermsDays: 14,
    paymentTermsNotes:
      "Thank you for your business. Payment is due within 14 days.\nBank transfer: Harbor Credit Union · Acct ending 4821.",
    timezone: "America/Los_Angeles",
  });

  const today = getTodayISO(settings.timezone);
  const now = new Date().toISOString();

  const customerData = [
    {
      name: "Harbor & Co.",
      contactName: "Elena Ruiz",
      email: "billing@harbor.co",
      phone: "(503) 555-0142",
      billingAddress: "214 Harbor Ave\nPortland, OR 97209",
    },
    {
      name: "Lumen Labs",
      contactName: "Theo Park",
      email: "billing@lumenlabs.io",
      phone: "(415) 555-0188",
      billingAddress: "88 Market Street\nSan Francisco, CA 94105",
    },
    {
      name: "Cedar & Stone",
      contactName: "Priya Nair",
      email: "accounts@cedarstone.com",
      phone: "(512) 555-0116",
      billingAddress: "1701 Cedar Blvd\nAustin, TX 78701",
    },
    {
      name: "Atlas Coffee",
      contactName: "Sam Rivera",
      email: "hello@atlascoffee.co",
      phone: "(206) 555-0134",
      billingAddress: "42 Roastery Lane\nSeattle, WA 98101",
    },
    {
      name: "Fieldwork Co.",
      contactName: "Jordan Lee",
      email: "finance@fieldwork.co",
      phone: "(720) 555-0193",
      billingAddress: "1440 Larimer Street\nDenver, CO 80202",
    },
    {
      name: "Juniper Works",
      contactName: "Amara Okafor",
      email: "billing@juniperworks.com",
      phone: "(312) 555-0177",
      billingAddress: "305 W Huron Street\nChicago, IL 60654",
    },
  ];

  const customerIds = new Map<string, number>();
  for (const customer of customerData) {
    const inserted = require(
      db
        .insert(customers)
        .values({ ...customer, notes: "", archived: false, createdAt: now, updatedAt: now })
        .returning({ id: customers.id })
        .get(),
      `customer ${customer.name}`,
    );
    customerIds.set(customer.name, inserted.id);
  }

  const serviceData = [
    {
      name: "Brand strategy workshop",
      description: "Half-day discovery and positioning workshop",
      unit: "Fixed project",
      defaultUnitPriceCents: 85_000,
      defaultTaxRateBps: 0,
      archived: false,
    },
    {
      name: "Design system audit",
      description: "Heuristic review and prioritized fixes",
      unit: "Hour",
      defaultUnitPriceCents: 12_000,
      defaultTaxRateBps: 825,
      archived: false,
    },
    {
      name: "Implementation notes",
      description: "Handoff documentation and recording",
      unit: "Fixed fee",
      defaultUnitPriceCents: 9_000,
      defaultTaxRateBps: 825,
      archived: false,
    },
    {
      name: "UX research sprint",
      description: "Interviews, synthesis, and opportunity map",
      unit: "Week",
      defaultUnitPriceCents: 240_000,
      defaultTaxRateBps: 0,
      archived: false,
    },
    {
      name: "Prototype build",
      description: "Interactive prototype in Figma",
      unit: "Hour",
      defaultUnitPriceCents: 14_500,
      defaultTaxRateBps: 825,
      archived: false,
    },
    {
      name: "Monthly retainer",
      description: "Ongoing design support · 20 hours",
      unit: "Month",
      defaultUnitPriceCents: 320_000,
      defaultTaxRateBps: 825,
      archived: true,
    },
  ];

  const serviceIds = new Map<string, number>();
  for (const service of serviceData) {
    const inserted = require(
      db
        .insert(services)
        .values({ ...service, createdAt: now, updatedAt: now })
        .returning({ id: services.id })
        .get(),
      `service ${service.name}`,
    );
    serviceIds.set(service.name, inserted.id);
  }

  function line(
    serviceName: string,
    quantityMilli: number,
    unitPriceCents?: number,
    taxRateBps?: number,
  ) {
    const service = serviceData.find((item) => item.name === serviceName);
    if (!service) throw new Error(`Unknown service ${serviceName}`);
    return {
      serviceId: serviceIds.get(serviceName) ?? null,
      description: service.name,
      quantityMilli,
      unitPriceCents: unitPriceCents ?? service.defaultUnitPriceCents,
      taxRateBps: taxRateBps ?? service.defaultTaxRateBps,
    };
  }

  const workshopLine = () => line("Brand strategy workshop", 1000);
  const auditLine = (hours: number) => line("Design system audit", hours * 1000);
  const notesLine = (qty: number) => line("Implementation notes", qty * 1000);
  const researchLine = () => line("UX research sprint", 1000);
  const prototypeLine = (hours: number) => line("Prototype build", hours * 1000);

  function createInvoice(
    number: "0007" | "0008" | "0009" | "0010" | "0011" | "0012",
    customerName: string,
    issueOffset: number,
    dueOffset: number,
    lines: ReturnType<typeof line>[],
  ) {
    const customerId = customerIds.get(customerName);
    if (!customerId) throw new Error(`Unknown customer ${customerName}`);
    const result = finalizeDraft(null, {
      customerId,
      issueDate: addDaysISO(today, issueOffset),
      dueDate: addDaysISO(today, dueOffset),
      notes: settings.paymentTermsNotes,
      lines,
    });
    if (!result.number.endsWith(number)) {
      throw new Error(`Expected invoice ${number}, got ${result.number}`);
    }
    return result.id;
  }

  // INV-0007 · Harbor & Co. — partially paid, not overdue.
  const harbor = createInvoice("0007", "Harbor & Co.", -6, 8, [
    workshopLine(),
    auditLine(6),
    notesLine(2),
  ]);
  recordPayment(harbor, {
    paidOn: addDaysISO(today, -2),
    amountCents: 50_000,
    method: "Bank transfer",
    reference: "ACH-8841",
  });

  // INV-0008 · Lumen Labs — unpaid.
  createInvoice("0008", "Lumen Labs", -12, 2, [auditLine(12), researchLine(), prototypeLine(4)]);

  // INV-0009 · Cedar & Stone — unpaid and overdue.
  createInvoice("0009", "Cedar & Stone", -20, -6, [workshopLine(), notesLine(2), auditLine(4)]);

  // INV-0010 · Atlas Coffee — paid in full.
  const atlas = createInvoice("0010", "Atlas Coffee", -24, -10, [
    researchLine(),
    auditLine(10),
  ]);
  const atlasInvoice = db.select().from(invoices).where(eq(invoices.id, atlas)).get();
  if (atlasInvoice) {
    recordPayment(atlas, {
      paidOn: addDaysISO(today, -9),
      amountCents: atlasInvoice.totalCents,
      method: "Bank transfer",
      reference: "ACH-8702",
    });
  }

  // INV-0011 · Fieldwork Co. — partially paid, not overdue.
  const fieldwork = createInvoice("0011", "Fieldwork Co.", -32, 14, [
    auditLine(8),
    prototypeLine(6),
  ]);
  const fieldworkInvoice = db.select().from(invoices).where(eq(invoices.id, fieldwork)).get();
  if (fieldworkInvoice) {
    recordPayment(fieldwork, {
      paidOn: addDaysISO(today, -15),
      amountCents: 50_000,
      method: "Credit card",
      reference: "Stripe · ch_3Q4x",
    });
  }

  // INV-0012 · Juniper Works — unpaid and overdue.
  createInvoice("0012", "Juniper Works", -35, -8, [workshopLine(), notesLine(2), auditLine(2)]);

  const expenseData = [
    {
      offset: -4,
      vendor: "Figma",
      category: "Software",
      description: "Design seats · monthly",
      amountCents: 4_500,
      paymentMethod: "Card",
      reference: "Visa •• 4242",
    },
    {
      offset: -7,
      vendor: "Studio Photographer",
      category: "Contractors",
      description: "Product photography · Q4 refresh",
      amountCents: 85_000,
      paymentMethod: "Bank transfer",
      reference: "ACH-2210",
    },
    {
      offset: -10,
      vendor: "Northstar Coworking",
      category: "Office",
      description: "December desk membership",
      amountCents: 65_000,
      paymentMethod: "Bank transfer",
      reference: "ACH-2201",
    },
    {
      offset: -16,
      vendor: "Delta Air Lines",
      category: "Travel",
      description: "Client workshop · San Francisco",
      amountCents: 41_840,
      paymentMethod: "Card",
      reference: "Visa •• 4242",
    },
    {
      offset: -22,
      vendor: "Google Workspace",
      category: "Software",
      description: "Business email & storage",
      amountCents: 3_000,
      paymentMethod: "Card",
      reference: "Visa •• 4242",
    },
    {
      offset: -31,
      vendor: "Paper & Post",
      category: "Office",
      description: "Thank-you cards & packaging",
      amountCents: 8_620,
      paymentMethod: "Card",
      reference: "Visa •• 4242",
    },
  ];
  db.insert(expenses)
    .values(
      expenseData.map(({ offset, ...expense }) => ({
        ...expense,
        spentOn: addDaysISO(today, offset),
        createdAt: now,
        updatedAt: now,
      })),
    )
    .run();

  const databasePath = path.resolve(
    process.env.DATABASE_PATH || path.join(process.cwd(), "data", "app.db"),
  );
  const counts = {
    customers: db.select().from(customers).all().length,
    services: db.select().from(services).all().length,
    invoices: db.select().from(invoices).all().length,
    payments: db.select().from(payments).all().length,
    expenses: db.select().from(expenses).all().length,
  };
  console.log(
    `Seeded Ledgerly: ${counts.customers} customers, ${counts.services} services, ${counts.invoices} invoices, ${counts.payments} payments, ${counts.expenses} expenses.`,
  );
  console.log(`Database: ${databasePath}`);
  console.log(`Business: Northstar Studio · Timezone: ${settings.timezone} · Today: ${today}`);

  const inContainer = fs.existsSync("/run/.containerenv") || fs.existsSync("/.dockerenv");
  if (!inContainer) {
    console.log(
      'This seeded the local database. If you are viewing the Podman app, run "npm run db:seed:podman" to seed its volume instead.',
    );
  }
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
