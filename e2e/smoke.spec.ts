import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

function requiredEnv(name: string, trim = false): string {
  const raw = process.env[name];
  const value = trim ? raw?.trim() : raw;
  if (!value) {
    throw new Error(
      `${name} must be set in .env or the environment to run E2E tests.`,
    );
  }
  return value;
}

const ADMIN_EMAIL = requiredEnv("ADMIN_EMAIL", true);
const ADMIN_PASSWORD = requiredEnv("ADMIN_PASSWORD");

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.locator("#email").fill(ADMIN_EMAIL);
  await page.locator("#password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/invoices$/);
}

test("unauthenticated visitors are redirected and the health endpoint is public", async ({
  page,
}) => {
  await page.goto("/invoices");
  await expect(page).toHaveURL(/\/login$/);
  const pdf = await page.request.get("/api/invoices/1/pdf");
  expect(pdf.status()).toBe(401);
  const health = await page.request.get("/api/health");
  expect(health.status()).toBe(200);
});

test("wrong credentials show a generic error, then login and logout work", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#email").fill(ADMIN_EMAIL);
  await page.locator("#password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);

  await page.locator("#password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/invoices$/);
  await expect(page.getByRole("heading", { level: 1, name: "Invoices" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("draft → finalize → PDF → payments → void", async ({ page }) => {
  await login(page);
  await page.goto("/invoices/new");
  await expect(page.getByRole("heading", { level: 1, name: "New invoice" })).toBeVisible();

  // Customer
  await page.locator("#invoice-customer").click();
  await page.getByRole("option", { name: "Harbor & Co.", exact: true }).click();

  // Add three services from the catalog.
  for (const service of [
    "Brand strategy workshop",
    "Design system audit",
    "Implementation notes",
  ]) {
    await page.getByRole("button", { name: "Add service" }).click();
    await page.getByRole("menuitem", { name: new RegExp(service) }).click();
  }
  await expect(page.getByText("3 items")).toBeVisible();

  // Edit quantities: 6 hours of audit, 2 fixed-fee notes.
  await page.locator('input[aria-label="Line 2 quantity"]:visible').fill("6");
  await page.locator('input[aria-label="Line 3 quantity"]:visible').fill("2");

  // Live totals: $850 (0%) + 6 × $120 (8.25%) + 2 × $90 (8.25%).
  const summaryCard = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Summary" }) });
  await expect(summaryCard.getByText("$1,750.00")).toBeVisible();
  await expect(summaryCard.getByText("$74.25")).toBeVisible();
  await expect(summaryCard.getByText("$1,824.25")).toBeVisible();

  // Save draft and verify the URL moves to the persisted draft.
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.waitForURL(/\/invoices\/\d+\/edit$/);
  const editUrl = page.url();
  const invoiceId = Number(editUrl.match(/\/invoices\/(\d+)\/edit$/)![1]);
  await expect(page.getByRole("heading", { level: 1, name: "Edit draft" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete draft" })).toBeVisible();

  // Finalize.
  await page.getByRole("button", { name: "Finalize invoice" }).click();
  await page.waitForURL(new RegExp(`/invoices/${invoiceId}$`));
  await expect(page.getByRole("heading", { level: 1, name: "INV-0013" })).toBeVisible();
  await expect(page.getByText("Finalized", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Unpaid", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("$1,824.25").first()).toBeVisible();
  await expect(page.getByText("$74.25").first()).toBeVisible();

  // PDF download.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("INV-0013.pdf");
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const pdfBytes = fs.readFileSync(downloadPath!);
  expect(pdfBytes.subarray(0, 5).toString()).toBe("%PDF-");

  // Partial payment.
  await page.getByRole("button", { name: "Record payment" }).first().click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Record payment" })).toBeVisible();
  await expect(dialog.getByLabel("Amount")).toHaveValue("1824.25");
  await dialog.getByLabel("Amount").fill("500.00");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Partially paid").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove payment of $500.00" })).toBeVisible();

  // Overpayment is rejected client-side, then the remaining balance is accepted.
  await page.getByRole("button", { name: "Record payment" }).first().click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount").fill("2000.00");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Payment cannot exceed");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Amount").fill("1324.25");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Paid in full")).toBeVisible();
  await expect(page.getByRole("button", { name: "Record payment" })).toHaveCount(0);

  // Remove both payments.
  await page.getByRole("button", { name: "Remove payment of $1,324.25" }).click();
  let alert = page.getByRole("alertdialog");
  await expect(alert.getByRole("heading", { name: "Remove this payment?" })).toBeVisible();
  await alert.getByRole("button", { name: "Remove payment", exact: true }).click();
  await expect(alert).toBeHidden();
  await expect(page.getByText("Partially paid").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Record payment" }).first()).toBeVisible();

  await page.getByRole("button", { name: "Remove payment of $500.00" }).click();
  alert = page.getByRole("alertdialog");
  await alert.getByRole("button", { name: "Remove payment", exact: true }).click();
  await expect(alert).toBeHidden();
  await expect(page.getByText("Unpaid", { exact: true }).first()).toBeVisible();

  // With no payments, the invoice can be voided.
  await page.getByRole("button", { name: "More invoice actions" }).click();
  await page.getByRole("menuitem", { name: "Void invoice" }).click();
  alert = page.getByRole("alertdialog");
  await expect(alert.getByRole("heading", { name: "Void this invoice?" })).toBeVisible();
  await alert.getByLabel("Reason for voiding").fill("Issued with the wrong due date.");
  await alert.getByRole("button", { name: "Void invoice", exact: true }).click();
  await expect(alert).toBeHidden();
  await expect(page.getByRole("heading", { name: "Invoice voided" })).toBeVisible();
  await expect(page.getByText("Void", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Record payment" })).toHaveCount(0);

  const voidPdf = await page.request.get(`/api/invoices/${invoiceId}/pdf`);
  expect(voidPdf.status()).toBe(200);
  expect(voidPdf.headers()["content-type"]).toContain("application/pdf");
});

test("customers can be created, validated, edited, archived, restored, and deleted only when unused", async ({
  page,
}) => {
  await login(page);
  await page.goto("/customers/new");
  await page.getByLabel("Customer name").fill("QA Customer Co.");
  await page.getByLabel("Contact person").fill("Quinn Avery");
  await page.getByLabel("Email").fill("qa@example.com");
  await page.getByLabel("Billing address").fill("10 Test Way\nPortland, OR 97205");
  await page.getByRole("button", { name: "Create customer" }).click();
  await page.waitForURL(/\/customers\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: "QA Customer Co." })).toBeVisible();

  // Server-side validation error.
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("#customer-email-error")).toBeVisible();
  await page.getByLabel("Email").fill("qa-updated@example.com");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Customer updated.").first()).toBeVisible();

  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page.getByText("Customer archived.").first()).toBeVisible();
  await expect(page.getByText("Archived", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(page.getByRole("button", { name: "Archive", exact: true })).toBeVisible();

  // Unused customer can be deleted.
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  let alert = page.getByRole("alertdialog");
  await alert.getByRole("button", { name: "Delete customer" }).click();
  await expect(alert).toBeHidden();
  await page.waitForURL(/\/customers$/);
  await expect(page.getByRole("link", { name: "QA Customer Co." })).toHaveCount(0);

  // A customer with invoices cannot be deleted.
  await page.getByRole("link", { name: "Harbor & Co.", exact: true }).click();
  await page.waitForURL(/\/customers\/\d+$/);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  alert = page.getByRole("alertdialog");
  await alert.getByRole("button", { name: "Delete customer" }).click();
  await expect(alert.getByRole("alert")).toContainText("cannot be deleted");
  await alert.getByRole("button", { name: "Cancel" }).click();
});

test("services can be created, edited, and deleted when unused", async ({ page }) => {
  await login(page);
  await page.goto("/services/new");
  await page.getByLabel("Service name").fill("QA Service");
  await page.getByLabel("Description").fill("Temporary service for smoke tests");
  await page.getByLabel("Default price").fill("150.50");
  await page.getByLabel("Default tax rate").fill("8.25");
  await page.getByRole("button", { name: "Create service" }).click();
  await page.waitForURL(/\/services\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: "QA Service" })).toBeVisible();

  await page.getByLabel("Service name").fill("QA Service Updated");
  await page.getByLabel("Default price").fill("155.00");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Service updated.").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "QA Service Updated" })).toBeVisible();

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const alert = page.getByRole("alertdialog");
  await alert.getByRole("button", { name: "Delete service" }).click();
  await expect(alert).toBeHidden();
  await page.waitForURL(/\/services$/);
  await expect(page.getByRole("link", { name: "QA Service Updated" })).toHaveCount(0);
});

test("settings save and the live preview updates", async ({ page }) => {
  await login(page);
  await page.goto("/settings");
  await page.getByLabel("Business name").fill("Northstar Studio QA");
  await expect(page.getByText("Northstar Studio QA").first()).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).first().click();
  await expect(page.getByText("Settings saved.").first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Business name")).toHaveValue("Northstar Studio QA");

  // Restore so the seeded state is ready for the next test run.
  await page.getByLabel("Business name").fill("Northstar Studio");
  await page.getByRole("button", { name: "Save changes" }).first().click();
  await expect(page.getByText("Settings saved.").first()).toBeVisible();
});

test("drafts can be created and deleted", async ({ page }) => {
  await login(page);
  await page.goto("/invoices/new");
  await page.locator("#invoice-customer").click();
  await page.getByRole("option", { name: "Lumen Labs", exact: true }).click();
  await page.getByRole("button", { name: "Add service" }).click();
  await page.getByRole("menuitem", { name: /Design system audit/ }).click();
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.waitForURL(/\/invoices\/\d+\/edit$/);
  await expect(page.getByRole("heading", { level: 1, name: "Edit draft" })).toBeVisible();

  await page.getByRole("button", { name: "Delete draft" }).click();
  const alert = page.getByRole("alertdialog");
  await expect(alert.getByRole("heading", { name: "Delete this draft?" })).toBeVisible();
  await alert.getByRole("button", { name: "Delete draft", exact: true }).click();
  await expect(alert).toBeHidden();
  await page.waitForURL(/\/invoices$/);
  await expect(page.getByText("Draft deleted.").first()).toBeVisible();
});

test("customers and services can be created and edited in responsive modals, and table search filters rows", async ({
  page,
}) => {
  await login(page);
  await page.goto("/customers");

  // Create customer in a modal.
  await page.getByRole("button", { name: "New customer" }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "New customer" })).toBeVisible();
  await dialog.getByLabel("Customer name").fill("Modal Customer Co.");
  await dialog.getByLabel("Contact person").fill("Morgan Modal");
  await dialog.getByLabel("Email").fill("modal@example.com");
  await dialog.getByRole("button", { name: "Create customer" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Modal Customer Co.", exact: true })).toBeVisible();

  // Edit customer in a modal.
  await page.getByRole("button", { name: "Edit Modal Customer Co." }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Customer name")).toHaveValue("Modal Customer Co.");
  await dialog.getByLabel("Customer name").fill("Modal Customer Updated");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Modal Customer Updated", exact: true })).toBeVisible();

  // Search filters the responsive table/card list and clear restores it.
  const customerSearch = page.getByRole("searchbox", { name: "Search customers" });
  await customerSearch.fill("Harbor");
  await customerSearch.press("Enter");
  await page.waitForURL(/\/customers\?q=Harbor$/);
  await expect(page.getByRole("link", { name: "Harbor & Co.", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Modal Customer Updated", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear search" }).click();
  await page.waitForURL(/\/customers$/);
  await expect(page.getByRole("link", { name: "Modal Customer Updated", exact: true })).toBeVisible();

  // Create and edit a service in modals.
  await page.goto("/services");
  await page.getByRole("button", { name: "New service" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Service name").fill("Modal Service");
  await dialog.getByLabel("Default price").fill("199.00");
  await dialog.getByLabel("Default tax rate").fill("8.25");
  await dialog.getByRole("button", { name: "Create service" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Modal Service", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Edit Modal Service" }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Service name")).toHaveValue("Modal Service");
  await dialog.getByLabel("Default price").fill("205.00");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("$205.00").first()).toBeVisible();
});

test("customers and services can be archived and restored from edit modals", async ({ page }) => {
  await login(page);
  await page.goto("/customers");

  await page.getByRole("button", { name: "Edit Harbor & Co." }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Harbor & Co.", exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Archived", exact: true }).click();
  await page.waitForURL(/\/customers\?view=archived$/);
  await expect(page.getByRole("link", { name: "Harbor & Co.", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Edit Harbor & Co." }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("No archived customers found.")).toBeVisible();

  await page.goto("/customers");
  await expect(page.getByRole("link", { name: "Harbor & Co.", exact: true })).toBeVisible();

  await page.goto("/services");
  await page.getByRole("button", { name: "Edit Design system audit" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Design system audit", exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Archived", exact: true }).click();
  await page.waitForURL(/\/services\?view=archived$/);
  await expect(page.getByRole("link", { name: "Design system audit", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Edit Design system audit" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Design system audit", exact: true })).toHaveCount(0);

  await page.goto("/services");
  await expect(page.getByRole("link", { name: "Design system audit", exact: true })).toBeVisible();
});

test("new invoice keeps a usable line-item description width and clears the last line", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page);
  await page.goto("/invoices/new");

  await page.locator("#invoice-customer").click();
  await page.getByRole("option", { name: "Lumen Labs", exact: true }).click();
  await page.getByRole("button", { name: "Add service" }).click();
  await page.getByRole("menuitem", { name: /Design system audit/ }).click();

  const description = page.locator('input[aria-label="Line 1 description"]:visible');
  const quantity = page.locator('input[aria-label="Line 1 quantity"]:visible');
  const unitPrice = page.locator('input[aria-label="Line 1 unit price"]:visible');
  await expect(description).toHaveValue("Design system audit");
  const descriptionBox = await description.boundingBox();
  expect(descriptionBox?.width ?? 0).toBeGreaterThan(300);

  await page.getByRole("button", { name: "Clear line 1" }).click();
  await expect(description).toHaveValue("");
  await expect(quantity).toHaveValue("1");
  await expect(unitPrice).toHaveValue("");
  await expect(page.getByText("1 item")).toBeVisible();

  await description.fill("Custom consulting");
  await unitPrice.fill("125.00");
  await expect(description).toHaveValue("Custom consulting");
});

test("desktop sidebar collapses to an icon rail, shows tooltips, and persists", async ({ page }) => {
  await login(page);
  const sidebar = page.locator("#app-sidebar");
  await expect(sidebar).toBeVisible();
  const width = async () => Math.round((await sidebar.boundingBox())?.width ?? 0);
  expect(await width()).toBe(240);

  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect.poll(width).toBe(72);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("ledgerly:sidebar:collapsed")))
    .toBe("true");

  await page.getByRole("link", { name: "Invoices", exact: true }).hover();
  await expect(page.getByRole("tooltip")).toHaveText("Invoices");

  await page.reload();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  await expect.poll(width).toBe(72);

  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect.poll(width).toBe(240);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("ledgerly:sidebar:collapsed")))
    .toBe("false");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sidebar).toBeHidden();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("theme toggle switches dark mode and persists the choice", async ({ page }) => {
  await login(page);
  const html = page.locator("html");

  await page.getByRole("button", { name: "Change color theme" }).click();
  await page.getByRole("menuitem", { name: "Dark", exact: true }).click();
  await expect(html).toHaveClass(/dark/);
  const darkBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(darkBackground).toBe("rgb(9, 9, 11)");

  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await expect(
    page.getByRole("button", { name: "Change color theme" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Change color theme" }).click();
  await page.getByRole("menuitem", { name: "Light", exact: true }).click();
  await expect(html).not.toHaveClass(/dark/);
  await page.reload();
  await expect(html).not.toHaveClass(/dark/);
});

test("modals fit and work on a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/customers");
  await page.getByRole("button", { name: "New customer" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);

  const viewport = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.innerWidth);

  await dialog.getByLabel("Customer name").fill("Mobile Modal Customer");
  await dialog.getByRole("button", { name: "Create customer" }).click();
  await expect(dialog).toBeHidden();

  const search = page.getByRole("searchbox", { name: "Search customers" });
  await search.fill("Mobile Modal");
  await search.press("Enter");
  await page.waitForURL(/\/customers\?q=Mobile\+Modal$/);
  await expect(page.getByText("Mobile Modal Customer").filter({ visible: true }).first()).toBeVisible();
});

test("cashflow expenses can be added, searched, filtered, edited, and deleted", async ({
  page,
}) => {
  await login(page);
  await page.goto("/cashflow");
  await expect(page.getByRole("heading", { level: 1, name: "Cashflow" })).toBeVisible();
  await expect(page.getByText("Cash in", { exact: true })).toBeVisible();
  await expect(page.getByText("Net cashflow", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /View \d{4}-\d{2} cashflow/ }).first()).toBeVisible();

  await page.getByRole("button", { name: "New expense" }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator("#expense-vendor").fill("E2E Supplies");
  await dialog.locator("#expense-category").click();
  await page.getByRole("option", { name: "Office", exact: true }).click();
  await dialog.locator("#expense-amount").fill("42.50");
  await dialog.locator("#expense-reference").fill("Test ref");
  await dialog.locator("#expense-description").fill("E2E test expense");
  await dialog.getByRole("button", { name: "Add expense" }).click();
  await expect(dialog).toBeHidden();
  const table = page.getByRole("table", { name: "Expenses" });
  await expect(table).toBeVisible();
  await expect(table.getByText("E2E Supplies", { exact: true })).toBeVisible();
  await expect(table.getByText("$42.50", { exact: true })).toBeVisible();

  const search = page.getByRole("searchbox", { name: "Search expenses" });
  await search.fill("E2E Supplies");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/cashflow\?q=E2E\+Supplies$|\/cashflow\?q=E2E%20Supplies$/);
  await expect(table.getByText("E2E Supplies", { exact: true })).toBeVisible();
  await search.fill("");
  await search.press("Enter");
  await page.waitForURL(/\/cashflow$/);

  await page.getByRole("combobox", { name: "Filter expenses by category" }).click();
  await page.getByRole("option", { name: "Office", exact: true }).click();
  await page.waitForURL(/category=Office/);
  await expect(table.getByText("E2E Supplies", { exact: true })).toBeVisible();
  await expect(table.getByText("Figma", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Edit expense from E2E Supplies" }).click();
  dialog = page.getByRole("dialog");
  await dialog.locator("#expense-vendor").fill("E2E Supplies Updated");
  await dialog.locator("#expense-amount").fill("55.00");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(table.getByText("E2E Supplies Updated", { exact: true })).toBeVisible();
  await expect(table.getByText("$55.00", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Edit expense from E2E Supplies Updated" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Delete expense" }).click();
  await expect(confirm).toBeHidden();
  await expect(dialog).toBeHidden();
  await expect(table.getByText("E2E Supplies Updated", { exact: true })).toHaveCount(0);
});

test("cashflow page and expense dialog fit mobile and month navigation works", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/cashflow");
  await expect(page.getByRole("heading", { level: 1, name: "Cashflow" })).toBeVisible();

  let viewport = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.innerWidth);

  await page.getByRole("link", { name: /View \d{4}-\d{2} cashflow/ }).first().click();
  await page.waitForURL(/\/cashflow\?month=\d{4}-\d{2}$/);
  await page.getByRole("link", { name: "This month", exact: true }).click();
  await page.waitForURL(/\/cashflow$/);

  await page.getByRole("button", { name: /Edit expense from/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  await expect(dialog.getByRole("button", { name: "Delete" })).toBeVisible();

  viewport = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.innerWidth);
});

test("invoice table fits at 1280px, sorts by column, and persists resized widths", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page);
  await page.goto("/invoices");

  const table = page.getByRole("table", { name: "Invoices" });
  await expect(table).toBeVisible();

  const tableOverflow = () =>
    page.evaluate(() => {
      const element = document.querySelector('table[aria-label="Invoices"]');
      const wrapper = element?.parentElement?.parentElement;
      return {
        wrapperScroll: wrapper?.scrollWidth ?? 0,
        wrapperClient: wrapper?.clientWidth ?? 0,
        docScroll: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });

  let overflow = await tableOverflow();
  expect(overflow.wrapperScroll).toBeLessThanOrEqual(overflow.wrapperClient);
  expect(overflow.docScroll).toBeLessThanOrEqual(overflow.innerWidth);

  // Sort by total ascending, then descending.
  const totalSort = page.getByRole("button", { name: "Sort by Total" });
  const totalHeader = table.locator("thead th").nth(3);
  const totalValues = async () =>
    table
      .locator("tbody tr")
      .evaluateAll((rows) =>
        rows.map((row) => Number((row.children[3].textContent ?? "").replace(/[^0-9.]/g, ""))),
      );

  await totalSort.click();
  await expect(totalHeader).toHaveAttribute("aria-sort", "ascending");
  let totals = await totalValues();
  expect(totals).toEqual([...totals].sort((a, b) => a - b));

  await totalSort.click();
  await expect(totalHeader).toHaveAttribute("aria-sort", "descending");
  totals = await totalValues();
  expect(totals).toEqual([...totals].sort((a, b) => b - a));

  // Resize the Customer column narrower.
  const handle = page.getByRole("separator", { name: "Resize Customer column" });
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  const readWidths = () =>
    table.locator("col").evaluateAll((cols) => cols.map((col) => col.style.width));
  const beforeWidths = await readWidths();

  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 - 30, box!.y + box!.height / 2, { steps: 5 });
  await page.mouse.up();

  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("ledgerly:table:invoices:widths")))
    .not.toBeNull();
  const resizedWidths = await readWidths();
  expect(resizedWidths).not.toEqual(beforeWidths);

  await page.reload();
  await expect(table).toBeVisible();
  await expect.poll(readWidths).toEqual(resizedWidths);

  overflow = await tableOverflow();
  expect(overflow.wrapperScroll).toBeLessThanOrEqual(overflow.wrapperClient);
  expect(overflow.docScroll).toBeLessThanOrEqual(overflow.innerWidth);

  // Double-clicking a handle resets all widths.
  await page.getByRole("separator", { name: "Resize Customer column" }).dblclick();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("ledgerly:table:invoices:widths")))
    .toBeNull();
  await expect.poll(readWidths).toEqual(beforeWidths);

  // At 768px the table still fits without horizontal overflow.
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(table).toBeVisible();
  overflow = await tableOverflow();
  expect(overflow.wrapperScroll).toBeLessThanOrEqual(overflow.wrapperClient);
  expect(overflow.docScroll).toBeLessThanOrEqual(overflow.innerWidth);

  // Below the md breakpoint the cards replace the table with no page overflow.
  await page.setViewportSize({ width: 767, height: 900 });
  await expect(table).toBeHidden();
  const narrowOverflow = await page.evaluate(() => ({
    docScroll: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(narrowOverflow.docScroll).toBeLessThanOrEqual(narrowOverflow.innerWidth);
});
