import type { Metadata } from "next";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SummaryCard } from "@/components/summary-card";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { TableSearch } from "@/components/table-search";
import { ExpenseCategoryFilter } from "@/components/expense-category-filter";
import { ExpenseDialog } from "@/components/expense-dialog";
import { ExpenseTable } from "@/components/expense-table";
import { Button } from "@/components/ui/button";
import { listCashflow } from "@/lib/cashflow";
import type { ExpenseCategory } from "@/lib/types";
import { formatDate, formatMoney, getTodayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Cashflow" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CashflowPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = (first(params.q) ?? "").trim();
  const data = listCashflow({
    month: first(params.month),
    category: first(params.category),
    q,
  });
  const today = getTodayISO(data.timezone);
  const { summary, items, currency, monthLabel } = data;
  const hasFilter = Boolean(q) || Boolean(data.activeCategory);
  const monthParam = data.month === data.currentMonth ? undefined : data.month;
  const categoryParam = data.activeCategory ?? undefined;

  function cashflowHref(
    monthValue: string | undefined,
    category: ExpenseCategory | null,
    query: string,
  ) {
    const nextParams = new URLSearchParams();
    if (monthValue && monthValue !== data.currentMonth) nextParams.set("month", monthValue);
    if (category) nextParams.set("category", category);
    if (query.trim()) nextParams.set("q", query.trim());
    const suffix = nextParams.toString();
    return suffix ? `/cashflow?${suffix}` : "/cashflow";
  }

  const netMeta =
    summary.netCents < 0
      ? "Spent more than received"
      : summary.netCents === 0
        ? "Cash in equals expenses"
        : "Cash in minus expenses";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Cashflow"
        description="Payments received and business expenses in one place."
        actions={
          <ExpenseDialog
            mode="new"
            currency={currency}
            today={today}
            trigger={
              <Button>
                <Plus />
                New expense
              </Button>
            }
          />
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex h-10 items-center rounded-[10px] border border-border bg-card">
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="ml-1"
          >
            <Link
              href={cashflowHref(data.prevMonth, data.activeCategory, q)}
              aria-label={`View ${data.prevMonth} cashflow`}
              title="Previous month"
            >
              <ChevronLeft />
            </Link>
          </Button>
          <span className="w-36 text-center text-sm font-medium text-foreground" aria-live="polite">
            {monthLabel}
          </span>
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="mr-1"
          >
            <Link
              href={cashflowHref(data.nextMonth, data.activeCategory, q)}
              aria-label={`View ${data.nextMonth} cashflow`}
              title="Next month"
            >
              <ChevronRight />
            </Link>
          </Button>
        </div>
        {data.isCurrentMonth ? (
          <StatusBadge tone="neutral">This month</StatusBadge>
        ) : (
          <Button asChild variant="ghost" size="sm">
            <Link href={cashflowHref(data.currentMonth, data.activeCategory, q)}>
              This month
            </Link>
          </Button>
        )}
      </div>

      <div className="motion-stagger grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          label="Cash in"
          value={formatMoney(summary.cashInCents, currency)}
          meta={
            summary.paymentCount === 0
              ? "No payments received"
              : `From ${summary.paymentCount} payment${summary.paymentCount === 1 ? "" : "s"} received`
          }
        />
        <SummaryCard
          label="Expenses"
          value={formatMoney(summary.expensesCents, currency)}
          meta={
            summary.expenseCount === 0
              ? "No expenses recorded"
              : `Across ${summary.expenseCount} expense${summary.expenseCount === 1 ? "" : "s"}`
          }
        />
        <SummaryCard
          label="Net cashflow"
          value={formatMoney(summary.netCents, currency)}
          meta={netMeta}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ExpenseCategoryFilter
          key={categoryParam ?? "all"}
          current={data.activeCategory}
          month={monthParam}
          q={q || undefined}
        />
        <TableSearch
          key={`${q}|${monthParam ?? data.currentMonth}|${categoryParam ?? "all"}`}
          initialQuery={q}
          placeholder="Search expenses…"
          preserve={{ month: monthParam, category: categoryParam }}
        />
      </div>

      {items.length === 0 ? (
        hasFilter ? (
          <div className="rounded-xl border border-border bg-card px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">No expenses match these filters.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try another category or clear the search.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href={cashflowHref(data.month, null, "")}>Clear filters</Link>
            </Button>
          </div>
        ) : (
          <EmptyState
            icon={Wallet}
            title={`No expenses in ${monthLabel}`}
            description="Record business expenses to see them alongside the payments you received this month."
            actions={
              <ExpenseDialog
                mode="new"
                currency={currency}
                today={today}
                trigger={
                  <Button>
                    <Plus />
                    New expense
                  </Button>
                }
              />
            }
          />
        )
      ) : (
        <>
          <div className="hidden md:block">
            <ExpenseTable expenses={items} currency={currency} />
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            {items.map((expense) => (
              <div
                key={expense.id}
                className="relative rounded-xl border border-border bg-card p-4 pr-12 transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-ring/40 hover:bg-muted/30 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-foreground">
                      {expense.vendor}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {formatDate(expense.spentOn)} · {expense.category}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-sm font-semibold tabular-nums">
                    {formatMoney(expense.amountCents, currency)}
                  </div>
                </div>
                <div className="mt-2.5 space-y-1 text-xs text-muted-foreground">
                  {expense.description ? (
                    <div className="truncate">{expense.description}</div>
                  ) : null}
                  <div className="truncate">
                    {expense.paymentMethod}
                    {expense.reference ? ` · ${expense.reference}` : ""}
                  </div>
                </div>
                <div className="absolute top-2.5 right-2">
                  <ExpenseDialog
                    mode="edit"
                    expense={expense}
                    currency={currency}
                    today={expense.spentOn}
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit expense from ${expense.vendor}`}
                      >
                        <Pencil />
                      </Button>
                    }
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="text-xs text-muted-foreground">
            Showing {items.length} expense{items.length === 1 ? "" : "s"} in {monthLabel}
            {hasFilter ? " matching your filters" : ""}
            <span className="hidden md:inline">
              {" "}· Click a column header to sort · drag column edges to resize · double-click a
              handle to reset
            </span>
          </div>
        </>
      )}
    </div>
  );
}
