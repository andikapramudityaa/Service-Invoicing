import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { TableSearch } from "@/components/table-search";
import { CustomerDialog } from "@/components/customer-dialog";
import { CustomerTable } from "@/components/customer-table";
import { Button } from "@/components/ui/button";
import { listCustomers } from "@/lib/customers";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";
  const showArchived = (Array.isArray(params.view) ? params.view[0] : params.view) === "archived";
  const customers = listCustomers({ q, archived: showArchived });
  const currency = getSettings().currency;
  const hasFilter = Boolean(q) || showArchived;

  function hrefFor(archived: boolean) {
    const search = new URLSearchParams();
    if (archived) search.set("view", "archived");
    if (q) search.set("q", q);
    const suffix = search.toString();
    return suffix ? `/customers?${suffix}` : "/customers";
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Customers"
        description="People and businesses you invoice."
        actions={
          <CustomerDialog
            mode="new"
            trigger={
              <Button>
                <Plus />
                New customer
              </Button>
            }
          />
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex w-fit items-center gap-1 rounded-[10px] bg-muted p-1">
          {[
            { label: "All customers", archived: false },
            { label: "Archived", archived: true },
          ].map((tab) => {
            const active = showArchived === tab.archived;
            return (
              <Link
                key={tab.label}
                href={hrefFor(tab.archived)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center justify-center rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "border border-input bg-background text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        <TableSearch
          key={`${q}|${showArchived ? "archived" : "all"}`}
          initialQuery={q}
          placeholder="Search customers…"
          preserve={{ view: showArchived ? "archived" : undefined }}
        />
      </div>

      {customers.length === 0 ? (
        hasFilter ? (
          <div className="rounded-xl border border-border bg-card px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">
              {showArchived ? "No archived customers found." : "No customers match your search."}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try a different search or view all customers.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/customers">Clear filters</Link>
            </Button>
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title="No customers yet"
            description="Add the people and businesses you invoice. They will be available when you create an invoice."
            actions={
              <CustomerDialog
                mode="new"
                trigger={
                  <Button>
                    <Plus />
                    New customer
                  </Button>
                }
              />
            }
          />
        )
      ) : (
        <>
          <div className="hidden md:block">
            <CustomerTable customers={customers} currency={currency} />
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            {customers.map((customer) => (
              <div
                key={customer.id}
                className="relative rounded-xl border border-border bg-card p-4 transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-ring/40 hover:bg-muted/30 hover:shadow-sm"
              >
                <Link href={`/customers/${customer.id}`} className="block pr-10">
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">{customer.name}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {customer.contactName || "No contact person"}
                    </div>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3 text-sm">
                    <div className="min-w-0 truncate text-muted-foreground">
                      {customer.email || customer.phone || "No contact details"}
                    </div>
                    <div className="shrink-0 text-right font-medium tabular-nums">
                      {customer.outstandingCents > 0
                        ? formatMoney(customer.outstandingCents, currency)
                        : "—"}
                    </div>
                  </div>
                </Link>
                <div className="absolute top-2.5 right-2">
                  <CustomerDialog
                    mode="edit"
                    customer={customer}
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${customer.name}`}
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
            Showing {customers.length} customer{customers.length === 1 ? "" : "s"}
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
