import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus, ReceiptText } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SummaryCard } from "@/components/summary-card";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { TableSearch } from "@/components/table-search";
import { InvoiceTable } from "@/components/invoice-table";
import { Button } from "@/components/ui/button";
import { listInvoices, type InvoiceFilter } from "@/lib/invoices";
import { invoiceStatusDisplay } from "@/lib/invoice-display";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Invoices" };

const FILTERS: { value: InvoiceFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unpaid", label: "Unpaid" },
  { value: "partial", label: "Partially paid" },
  { value: "overdue", label: "Overdue" },
  { value: "paid", label: "Paid" },
];

function normalizeFilter(value: string | string[] | undefined): InvoiceFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  const allowed: InvoiceFilter[] = ["all", "unpaid", "partial", "overdue", "paid", "draft", "void"];
  return allowed.includes(raw as InvoiceFilter) ? (raw as InvoiceFilter) : "all";
}

function invoicesHref(filter: InvoiceFilter, query: string) {
  const params = new URLSearchParams();
  if (filter !== "all") params.set("status", filter);
  if (query) params.set("q", query);
  const suffix = params.toString();
  return suffix ? `/invoices?${suffix}` : "/invoices";
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";
  const filter = normalizeFilter(params.status);
  const data = listInvoices({ q, status: filter });
  const { summary, items, currency } = data;
  const hasAnyFilter = Boolean(q) || filter !== "all";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Invoices"
        description="Create, send, and track payment for every service invoice."
        actions={
          <Button asChild>
            <Link href="/invoices/new">
              <Plus />
              New invoice
            </Link>
          </Button>
        }
      />

      <div className="motion-stagger grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          label="Outstanding"
          value={formatMoney(summary.outstandingCents, currency)}
          meta={
            summary.openCount === 0
              ? "No open invoices"
              : `Across ${summary.openCount} open invoice${summary.openCount === 1 ? "" : "s"}`
          }
        />
        <SummaryCard
          label="Overdue"
          value={formatMoney(summary.overdueCents, currency)}
          meta={
            summary.overdueCount === 0
              ? "Nothing past due"
              : `${summary.overdueCount} invoice${summary.overdueCount === 1 ? "" : "s"} need attention`
          }
        />
        <SummaryCard
          label="Paid this month"
          value={formatMoney(summary.paidThisMonthCents, currency)}
          meta={`${summary.settledThisMonthCount} invoice${summary.settledThisMonthCount === 1 ? "" : "s"} settled`}
        />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-[10px] bg-muted p-1">
          {FILTERS.map((item) => {
            const active = filter === item.value;
            return (
              <Link
                key={item.value}
                href={invoicesHref(item.value, q)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "border border-input bg-background text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <TableSearch
          key={`${q}|${filter}`}
          initialQuery={q}
          placeholder="Search invoices…"
          preserve={{ status: filter !== "all" ? filter : undefined }}
        />
      </div>

      {items.length === 0 ? (
        hasAnyFilter ? (
          <div className="rounded-xl border border-border bg-card px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">No invoices match these filters.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try a different status or clear the search.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/invoices">Clear filters</Link>
            </Button>
          </div>
        ) : (
          <EmptyState
            icon={ReceiptText}
            title="No invoices yet"
            description="Create your first invoice to start tracking payments and balances."
            actions={
              <>
                <Button asChild>
                  <Link href="/invoices/new">
                    <Plus />
                    New invoice
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/customers/new">Add a customer</Link>
                </Button>
              </>
            }
          />
        )
      ) : (
        <>
          <div className="hidden md:block">
            <InvoiceTable items={items} />
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            {items.map((invoice) => {
              const badge = invoiceStatusDisplay(invoice.status, invoice.paymentStatus);
              const href =
                invoice.status === "draft" ? `/invoices/${invoice.id}/edit` : `/invoices/${invoice.id}`;
              return (
                <Link
                  key={invoice.id}
                  href={href}
                  className="rounded-xl border border-border bg-card p-4 transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-ring/40 hover:bg-muted/30 hover:shadow-sm active:translate-y-0 active:scale-[0.995]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="font-medium text-foreground">
                      {invoice.number ?? "Draft"}
                    </div>
                    <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm text-muted-foreground">
                        {invoice.customerName}
                      </div>
                      <div
                        className={cn(
                          "mt-0.5 text-xs",
                          invoice.overdue ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        Due {formatDate(invoice.dueDate)}
                        {invoice.overdue ? " · Overdue" : ""}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-medium tabular-nums">
                        {formatMoney(invoice.balanceCents, invoice.currency)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        of {formatMoney(invoice.totalCents, invoice.currency)}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}

      {items.length > 0 ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Showing {items.length} invoice{items.length === 1 ? "" : "s"}
            {hasAnyFilter ? " matching your filters" : ""}
            <span className="hidden md:inline">
              {" "}· Click a column header to sort · drag column edges to resize · double-click a
              handle to reset
            </span>
          </span>
          {hasAnyFilter ? (
            <Link href="/invoices" className="inline-flex items-center gap-1 hover:text-foreground">
              View all <ArrowRight className="size-3.5" />
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
