"use client";

import Link from "next/link";
import { Ellipsis } from "lucide-react";
import type { InvoiceListItem } from "@/lib/invoices";
import { formatDate, formatMoney } from "@/lib/format";
import { invoiceStatusDisplay } from "@/lib/invoice-display";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/status-badge";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";

const STATUS_ORDER: Record<string, number> = {
  Draft: 0,
  Unpaid: 1,
  "Partially paid": 2,
  Paid: 3,
  Void: 4,
};

export function InvoiceTable({ items }: { items: InvoiceListItem[] }) {
  const columns: DataTableColumn<InvoiceListItem>[] = [
    {
      key: "number",
      label: "Invoice",
      defaultWidth: 0.12,
      minWidth: 84,
      sortable: true,
      sortValue: (item) => item.number ?? `Draft ${item.id}`,
      render: (item) => {
        const display = item.number ?? "Draft";
        const href =
          item.status === "draft" ? `/invoices/${item.id}/edit` : `/invoices/${item.id}`;
        return (
          <Link
            href={href}
            title={display}
            className="block truncate font-medium text-foreground underline-offset-4 hover:underline"
          >
            {display}
          </Link>
        );
      },
    },
    {
      key: "customer",
      label: "Customer",
      defaultWidth: 0.185,
      minWidth: 120,
      sortable: true,
      sortValue: (item) => item.customerName,
      render: (item) => (
        <span className="block truncate font-medium text-foreground" title={item.customerName}>
          {item.customerName}
        </span>
      ),
    },
    {
      key: "due",
      label: "Due",
      defaultWidth: 0.19,
      minWidth: 122,
      sortable: true,
      sortValue: (item) => item.dueDate,
      render: (item) => (
        <div>
          <div
            className={cn(
              "whitespace-nowrap",
              item.overdue ? "text-destructive" : "text-foreground",
            )}
          >
            {formatDate(item.dueDate)}
          </div>
          {item.overdue ? (
            <div className="mt-0.5 text-xs whitespace-nowrap text-destructive">Overdue</div>
          ) : null}
          <div
            className={cn(
              "text-xs whitespace-nowrap",
              item.overdue ? "text-destructive" : "mt-0.5 text-muted-foreground",
            )}
          >
            Issued {formatDate(item.issueDate)}
          </div>
        </div>
      ),
    },
    {
      key: "total",
      label: "Total",
      defaultWidth: 0.135,
      minWidth: 88,
      align: "right",
      sortable: true,
      sortValue: (item) => item.totalCents,
      render: (item) => (
        <span
          className="block truncate tabular-nums"
          title={formatMoney(item.totalCents, item.currency)}
        >
          {formatMoney(item.totalCents, item.currency)}
        </span>
      ),
    },
    {
      key: "balance",
      label: "Balance",
      defaultWidth: 0.135,
      minWidth: 88,
      align: "right",
      sortable: true,
      sortValue: (item) => item.balanceCents,
      render: (item) => {
        const settled =
          item.balanceCents === 0 && item.status !== "draft" && item.status !== "void";
        return (
          <span
            className={cn(
              "block truncate font-medium tabular-nums",
              settled ? "text-muted-foreground" : "text-foreground",
            )}
            title={formatMoney(item.balanceCents, item.currency)}
          >
            {formatMoney(item.balanceCents, item.currency)}
          </span>
        );
      },
    },
    {
      key: "status",
      label: "Status",
      sortLabel: "payment status",
      defaultWidth: 0.17,
      minWidth: 112,
      sortable: true,
      sortValue: (item) => {
        const badge = invoiceStatusDisplay(item.status, item.paymentStatus);
        return STATUS_ORDER[badge.label] ?? 99;
      },
      render: (item) => {
        const badge = invoiceStatusDisplay(item.status, item.paymentStatus);
        return <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>;
      },
    },
    {
      key: "action",
      label: "",
      defaultWidth: 0.065,
      minWidth: 44,
      align: "center",
      render: (item) => {
        const href =
          item.status === "draft" ? `/invoices/${item.id}/edit` : `/invoices/${item.id}`;
        return (
          <Button asChild variant="ghost" size="icon-xs" aria-label="Open invoice">
            <Link href={href}>
              <Ellipsis />
            </Link>
          </Button>
        );
      },
    },
  ];

  return (
    <DataTable
      tableId="invoices"
      ariaLabel="Invoices"
      columns={columns}
      rows={items}
      getRowKey={(item) => item.id}
    />
  );
}
