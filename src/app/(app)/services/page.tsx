import type { Metadata } from "next";
import Link from "next/link";
import { Info, Pencil, Plus, Wrench } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { TableSearch } from "@/components/table-search";
import { ServiceDialog } from "@/components/service-dialog";
import { ServiceTable } from "@/components/service-table";
import { Button } from "@/components/ui/button";
import { listServices } from "@/lib/customers";
import { getSettings } from "@/lib/settings";
import { formatMoney, formatTaxRate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Services" };

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";
  const showArchived = (Array.isArray(params.view) ? params.view[0] : params.view) === "archived";
  const services = listServices({ q, archived: showArchived });
  const { currency } = getSettings();
  const hasFilter = Boolean(q) || showArchived;

  function hrefFor(archived: boolean) {
    const search = new URLSearchParams();
    if (archived) search.set("view", "archived");
    if (q) search.set("q", q);
    const suffix = search.toString();
    return suffix ? `/services?${suffix}` : "/services";
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Services"
        description="Reusable services and rates you can add to an invoice."
        actions={
          <ServiceDialog
            mode="new"
            currency={currency}
            trigger={
              <Button>
                <Plus />
                New service
              </Button>
            }
          />
        }
      />

      <div className="flex items-start gap-2.5 rounded-[10px] bg-muted px-3.5 py-3 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          Adding a service copies its description, price, and tax rate into the invoice line. Edits
          stay local to that invoice.
        </span>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex w-fit items-center gap-1 rounded-[10px] bg-muted p-1">
          {[
            { label: "All services", archived: false },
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
          placeholder="Search services…"
          preserve={{ view: showArchived ? "archived" : undefined }}
        />
      </div>

      {services.length === 0 ? (
        hasFilter ? (
          <div className="rounded-xl border border-border bg-card px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">
              {showArchived ? "No archived services found." : "No services match your search."}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try a different search or view all services.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/services">Clear filters</Link>
            </Button>
          </div>
        ) : (
          <EmptyState
            icon={Wrench}
            title="No services yet"
            description="Add the services you offer with their default price and tax rate. Then add them to invoices in one click."
            actions={
              <ServiceDialog
                mode="new"
                currency={currency}
                trigger={
                  <Button>
                    <Plus />
                    New service
                  </Button>
                }
              />
            }
          />
        )
      ) : (
        <>
          <div className="hidden md:block">
            <ServiceTable services={services} currency={currency} />
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            {services.map(({ row: service }) => (
              <div
                key={service.id}
                className="relative rounded-xl border border-border bg-card p-4 transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-ring/40 hover:bg-muted/30 hover:shadow-sm"
              >
                <Link href={`/services/${service.id}`} className="block pr-10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">{service.name}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {service.description || "No description"}
                      </div>
                    </div>
                    <StatusBadge tone={service.archived ? "neutral" : "outline"}>
                      {service.archived ? "Archived" : "Active"}
                    </StatusBadge>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3 text-sm">
                    <div className="text-xs text-muted-foreground">
                      {service.unit} · {formatTaxRate(service.defaultTaxRateBps)} tax
                    </div>
                    <div className="font-medium tabular-nums">
                      {formatMoney(service.defaultUnitPriceCents, currency)}
                    </div>
                  </div>
                </Link>
                <div className="absolute top-2.5 right-2">
                  <ServiceDialog
                    mode="edit"
                    service={service}
                    currency={currency}
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${service.name}`}
                      >
                        <Pencil />
                      </Button>
                    }
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing {services.length} service{services.length === 1 ? "" : "s"}
              {hasFilter ? " matching your filters" : ""}
              <span className="hidden md:inline">
                {" "}· Click a column header to sort · drag column edges to resize · double-click a
                handle to reset
              </span>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
