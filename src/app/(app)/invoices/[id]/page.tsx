import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  CircleCheck,
  Clock,
  Download,
  Lock,
  Plus,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { PaymentDialogButton } from "@/components/payment-dialog-button";
import {
  DeletePaymentButton,
  InvoiceMenu,
} from "@/components/invoice-actions";
import { getInvoiceDetail } from "@/lib/invoices";
import { getSettings, getPaymentTermsLabel } from "@/lib/settings";
import { invoiceStatusDisplay, paymentDueLabel } from "@/lib/invoice-display";
import {
  formatDate,
  formatMoney,
  formatQuantity,
  formatTaxRate,
  getTodayISO,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const invoiceId = Number(id);
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) return { title: "Invoice" };
  const invoice = getInvoiceDetail(invoiceId);
  if (!invoice) return { title: "Invoice" };
  return { title: invoice.number ?? "Draft invoice" };
}

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const invoiceId = Number(id);
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) notFound();

  const invoice = getInvoiceDetail(invoiceId);
  if (!invoice) notFound();
  if (invoice.status === "draft") redirect(`/invoices/${invoice.id}/edit`);

  const settings = getSettings();
  const today = getTodayISO(settings.timezone);
  const currency = invoice.currency;
  const badge = invoiceStatusDisplay(invoice.status, invoice.paymentStatus);
  const lifecycle =
    invoice.status === "void"
      ? { label: "Void", tone: "neutral" as const }
      : { label: "Finalized", tone: "outline" as const };

  const customer = invoice.customerSnapshot;
  const issuer = invoice.issuerSnapshot;
  const customerName = customer?.name ?? invoice.customerName;
  const addressLines = (customer?.billingAddress ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const termsLabel = issuer?.paymentTermsLabel ?? getPaymentTermsLabel(settings.paymentTermsDays);
  const documentNotes = (invoice.notes || issuer?.defaultNotes || "").trim();

  const isVoid = invoice.status === "void";
  const isFinalized = invoice.status === "finalized";
  const balance = Math.max(0, invoice.balanceCents);
  const progress =
    invoice.totalCents > 0
      ? Math.min(100, Math.max(0, Math.round((invoice.paidCents / invoice.totalCents) * 100)))
      : 0;
  const canVoid = isFinalized && invoice.payments.length === 0;
  const finalizedDate = invoice.finalizedAt ? formatDate(invoice.finalizedAt.slice(0, 10)) : null;
  const pdfHref = `/api/invoices/${invoice.id}/pdf`;

  const description = [
    customerName,
    `Issued ${formatDate(invoice.issueDate)}`,
    `Due ${formatDate(invoice.dueDate)}`,
    termsLabel,
  ].join(" · ");

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/invoices"
        className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to invoices
      </Link>

      <PageHeader
        title={invoice.number ?? "Invoice"}
        description={description}
        titleAccessory={
          <>
            <StatusBadge tone={lifecycle.tone}>{lifecycle.label}</StatusBadge>
            {isFinalized ? <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge> : null}
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <a href={pdfHref}>
                <Download />
                Download PDF
              </a>
            </Button>
            {isFinalized && balance > 0 ? (
              <PaymentDialogButton
                invoiceId={invoice.id}
                invoiceNumber={invoice.number}
                balanceCents={balance}
                currency={currency}
                today={today}
              />
            ) : null}
            {canVoid ? <InvoiceMenu invoiceId={invoice.id} /> : null}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px] lg:items-start">
        <section className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-7">
          {isVoid ? (
            <div className="mb-6 flex flex-col gap-1 rounded-[10px] border border-status-danger-border bg-status-danger-bg px-4 py-3 text-sm text-status-danger-fg">
              <div className="flex items-center gap-2 font-semibold">
                <Ban className="size-4" aria-hidden="true" />
                VOID
              </div>
              <p className="text-xs leading-5">
                {invoice.voidReason ? `Reason: ${invoice.voidReason}` : "This invoice has been voided."}
                {invoice.voidedAt ? ` · ${formatDate(invoice.voidedAt.slice(0, 10))}` : ""}
              </p>
            </div>
          ) : null}

          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:gap-8">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
                BILLED TO
              </div>
              <div className="mt-1 text-lg font-semibold tracking-[-0.01em] text-foreground">
                {customerName}
              </div>
              <div className="mt-1 flex flex-col gap-0.5 text-sm text-muted-foreground">
                {customer?.contactName ? <span>{customer.contactName}</span> : null}
                {addressLines.length > 0 ? (
                  <span className="whitespace-pre-line">{addressLines.join("\n")}</span>
                ) : null}
                {customer?.email ? <span>{customer.email}</span> : null}
                {customer?.phone ? <span>{customer.phone}</span> : null}
              </div>
            </div>

            <div className="flex w-full shrink-0 flex-col gap-2 text-sm sm:w-[248px]">
              <div className="flex items-center justify-between gap-6">
                <span className="text-xs text-muted-foreground">Invoice number</span>
                <span className="font-medium">{invoice.number}</span>
              </div>
              <div className="flex items-center justify-between gap-6">
                <span className="text-xs text-muted-foreground">Issue date</span>
                <span className="font-medium">{formatDate(invoice.issueDate)}</span>
              </div>
              <div className="flex items-center justify-between gap-6">
                <span className="text-xs text-muted-foreground">Due date</span>
                <span className={cn("font-medium", invoice.overdue && "text-destructive")}>
                  {formatDate(invoice.dueDate)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-6">
                <span className="text-xs text-muted-foreground">Payment terms</span>
                <span className="font-medium">{termsLabel}</span>
              </div>
            </div>
          </div>

          <div className="my-6 border-t border-border" />

          <div className="hidden gap-3 border-b border-border pb-2.5 text-xs font-medium text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_56px_100px_84px_108px]">
            <div>Description</div>
            <div className="text-right">Qty</div>
            <div className="text-right">Unit price</div>
            <div className="text-right">Tax</div>
            <div className="text-right">Amount</div>
          </div>

          <div className="divide-y divide-border">
            {invoice.lines.map((line) => (
              <div
                key={line.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 py-3.5 md:grid-cols-[minmax(0,1fr)_56px_100px_84px_108px] md:items-center"
              >
                <div className="text-sm font-medium text-foreground md:font-normal">
                  {line.description || "Untitled item"}
                </div>
                <div className="text-right text-sm font-medium tabular-nums md:hidden">
                  {formatMoney(line.lineSubtotalCents, currency)}
                </div>
                <div className="hidden text-right text-sm tabular-nums md:block">
                  {formatQuantity(line.quantityMilli)}
                </div>
                <div className="hidden text-right text-sm tabular-nums md:block">
                  {formatMoney(line.unitPriceCents, currency)}
                </div>
                <div className="hidden text-right text-sm text-muted-foreground tabular-nums md:block">
                  {formatTaxRate(line.taxRateBps)}
                </div>
                <div className="hidden text-right text-sm font-medium tabular-nums md:block">
                  {formatMoney(line.lineSubtotalCents, currency)}
                </div>
                <div className="col-span-2 text-xs text-muted-foreground md:hidden">
                  {formatQuantity(line.quantityMilli)} × {formatMoney(line.unitPriceCents, currency)} · Tax{" "}
                  {formatTaxRate(line.taxRateBps)}
                </div>
              </div>
            ))}
          </div>

          <div className="ml-auto mt-2 w-full max-w-[308px] border-t border-border pt-3 text-sm">
            <div className="flex items-center justify-between py-1">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium tabular-nums">
                {formatMoney(invoice.subtotalCents, currency)}
              </span>
            </div>
            {invoice.taxBreakdown.length > 0 ? (
              invoice.taxBreakdown.map((row) => (
                <div key={row.taxRateBps} className="flex items-center justify-between py-1">
                  <span className="text-muted-foreground">Tax · {formatTaxRate(row.taxRateBps)}</span>
                  <span className="font-medium tabular-nums">
                    {formatMoney(row.taxCents, currency)}
                  </span>
                </div>
              ))
            ) : (
              <div className="flex items-center justify-between py-1">
                <span className="text-muted-foreground">Tax</span>
                <span className="font-medium tabular-nums">{formatMoney(0, currency)}</span>
              </div>
            )}
            <div className="my-2 border-t border-border" />
            <div className="flex items-center justify-between py-1">
              <span className="font-medium">Total</span>
              <span className="text-xl font-semibold tracking-[-0.02em] tabular-nums">
                {formatMoney(invoice.totalCents, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-muted-foreground">Paid</span>
              <span className="font-medium text-muted-foreground tabular-nums">
                {invoice.paidCents > 0
                  ? `− ${formatMoney(invoice.paidCents, currency)}`
                  : formatMoney(0, currency)}
              </span>
            </div>
            <div className="my-2 border-t border-border" />
            <div className="flex items-center justify-between py-1">
              <span className="text-lg font-semibold">Balance due</span>
              <span className="text-lg font-semibold tabular-nums">
                {formatMoney(balance, currency)}
              </span>
            </div>
          </div>

          {documentNotes ? (
            <div className="mt-6 rounded-[10px] bg-muted px-4 py-3.5">
              <div className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
                NOTES & PAYMENT TERMS
              </div>
              <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">
                {documentNotes}
              </p>
            </div>
          ) : null}
        </section>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          {isFinalized ? (
            <>
              <section className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-medium text-muted-foreground">Balance due</div>
                  <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                </div>
                <div className="text-[30px] leading-9 font-semibold tracking-[-0.03em] text-foreground tabular-nums">
                  {formatMoney(balance, currency)}
                </div>

                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-label="Invoice paid progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                >
                  <div
                    className="motion-progress h-full origin-left rounded-full bg-primary transition-[width] duration-300 ease-out"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <div className="flex items-start justify-between gap-4 text-sm">
                  <div>
                    <div className="text-xs text-muted-foreground">Paid</div>
                    <div className="mt-0.5 font-medium tabular-nums">
                      {formatMoney(invoice.paidCents, currency)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">Invoice total</div>
                    <div className="mt-0.5 font-medium tabular-nums">
                      {formatMoney(invoice.totalCents, currency)}
                    </div>
                  </div>
                </div>

                {balance > 0 ? (
                  <>
                    <PaymentDialogButton
                      invoiceId={invoice.id}
                      invoiceNumber={invoice.number}
                      balanceCents={balance}
                      currency={currency}
                      today={today}
                      className="w-full"
                    />
                    <div
                      className={cn(
                        "flex items-center gap-1.5 text-xs",
                        invoice.overdue ? "text-destructive" : "text-muted-foreground",
                      )}
                    >
                      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                      Payment due {formatDate(invoice.dueDate)} ·{" "}
                      {paymentDueLabel(invoice.daysUntilDue, invoice.overdue)}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-center gap-2 rounded-[10px] border border-status-success-border bg-status-success-bg px-3 py-2.5 text-sm font-medium text-status-success-fg">
                    <CircleCheck className="size-4" aria-hidden="true" />
                    Paid in full
                  </div>
                )}
              </section>

              <section className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold tracking-[-0.01em]">Payments</h2>
                  <span className="text-xs text-muted-foreground">
                    {invoice.payments.length} recorded
                  </span>
                </div>
                {invoice.payments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
                ) : (
                  <div className="flex flex-col">
                    {invoice.payments.map((payment) => (
                      <div
                        key={payment.id}
                        className="flex items-start justify-between gap-3 border-b border-border py-3 first:pt-0"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-foreground">
                            {formatDate(payment.paidOn)}
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground">
                            {payment.method}
                            {payment.reference ? ` · ${payment.reference}` : ""}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="text-sm font-medium tabular-nums">
                            {formatMoney(payment.amountCents, currency)}
                          </span>
                          <DeletePaymentButton
                            paymentId={payment.id}
                            invoiceId={invoice.id}
                            amountLabel={formatMoney(payment.amountCents, currency)}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-xs leading-4 text-muted-foreground">
                  Removing a payment recalculates the balance and payment status.
                </p>
              </section>

              <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Lock className="size-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">This invoice is locked</div>
                  <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                    {finalizedDate ? `Finalized ${finalizedDate}. ` : ""}
                    {invoice.payments.length > 0
                      ? "Remove all payments before voiding this invoice."
                      : "To change line items, void this invoice and create a new one."}
                  </p>
                </div>
              </div>
            </>
          ) : isVoid ? (
            <>
              <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold tracking-[-0.01em]">Invoice voided</h2>
                  <StatusBadge tone="neutral">Void</StatusBadge>
                </div>
                <p className="text-sm leading-6 text-muted-foreground">
                  This invoice keeps its number for your records and is excluded from outstanding
                  totals. It cannot accept payments.
                </p>
                <div className="rounded-[10px] bg-muted px-3 py-2.5">
                  <div className="text-xs text-muted-foreground">Reason</div>
                  <div className="mt-0.5 text-sm text-foreground">
                    {invoice.voidReason || "No reason recorded."}
                  </div>
                </div>
                {invoice.voidedAt ? (
                  <div className="text-xs text-muted-foreground">
                    Voided on {formatDate(invoice.voidedAt.slice(0, 10))}
                  </div>
                ) : null}
              </section>

              <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
                <h2 className="text-base font-semibold">Need to bill this work again?</h2>
                <p className="text-sm leading-5 text-muted-foreground">
                  Create a new invoice for the same customer. The voided invoice stays available as
                  a record.
                </p>
                <Button asChild className="w-full">
                  <Link href="/invoices/new">
                    <Plus />
                    New invoice
                  </Link>
                </Button>
              </section>
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
