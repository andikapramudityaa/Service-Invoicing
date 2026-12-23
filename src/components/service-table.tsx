"use client";

import Link from "next/link";
import { Pencil } from "lucide-react";
import type { ServiceListItem } from "@/lib/customers";
import { formatMoney, formatTaxRate } from "@/lib/format";
import { ServiceDialog } from "@/components/service-dialog";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";

export function ServiceTable({
  services,
  currency,
}: {
  services: ServiceListItem[];
  currency: string;
}) {
  const columns: DataTableColumn<ServiceListItem>[] = [
    {
      key: "service",
      label: "Service",
      defaultWidth: 0.34,
      minWidth: 180,
      sortable: true,
      sortValue: ({ row }) => row.name,
      render: ({ row: service }) => (
        <>
          <Link
            href={`/services/${service.id}`}
            title={service.name}
            className="block truncate font-medium text-foreground underline-offset-4 hover:underline"
          >
            {service.name}
          </Link>
          <div
            className="mt-0.5 truncate text-xs text-muted-foreground"
            title={service.description || "No description"}
          >
            {service.description || "No description"}
          </div>
        </>
      ),
    },
    {
      key: "unit",
      label: "Unit",
      defaultWidth: 0.155,
      minWidth: 80,
      sortable: true,
      sortValue: ({ row }) => row.unit,
      render: ({ row: service }) => (
        <span className="block truncate" title={service.unit}>
          {service.unit}
        </span>
      ),
    },
    {
      key: "price",
      label: "Default price",
      defaultWidth: 0.17,
      minWidth: 104,
      align: "right",
      sortable: true,
      sortValue: ({ row }) => row.defaultUnitPriceCents,
      render: ({ row: service }) => (
        <span
          className="block truncate font-medium tabular-nums"
          title={formatMoney(service.defaultUnitPriceCents, currency)}
        >
          {formatMoney(service.defaultUnitPriceCents, currency)}
        </span>
      ),
    },
    {
      key: "tax",
      label: "Tax rate",
      defaultWidth: 0.12,
      minWidth: 68,
      sortable: true,
      sortValue: ({ row }) => row.defaultTaxRateBps,
      render: ({ row: service }) => (
        <span className="block whitespace-nowrap text-muted-foreground">
          {formatTaxRate(service.defaultTaxRateBps)}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      defaultWidth: 0.15,
      minWidth: 88,
      sortable: true,
      sortValue: ({ row }) => (row.archived ? 1 : 0),
      render: ({ row: service }) => (
        <StatusBadge tone={service.archived ? "neutral" : "outline"}>
          {service.archived ? "Archived" : "Active"}
        </StatusBadge>
      ),
    },
    {
      key: "action",
      label: "",
      defaultWidth: 0.065,
      minWidth: 44,
      align: "center",
      render: ({ row: service }) => (
        <ServiceDialog
          mode="edit"
          service={service}
          currency={currency}
          trigger={
            <Button variant="ghost" size="icon-xs" aria-label={`Edit ${service.name}`}>
              <Pencil />
            </Button>
          }
        />
      ),
    },
  ];

  return (
    <DataTable
      tableId="services"
      ariaLabel="Services"
      columns={columns}
      rows={services}
      getRowKey={(item) => item.row.id}
    />
  );
}
