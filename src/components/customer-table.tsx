"use client";

import Link from "next/link";
import { Pencil } from "lucide-react";
import type { CustomerListItem } from "@/lib/customers";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CustomerDialog } from "@/components/customer-dialog";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";

export function CustomerTable({
  customers,
  currency,
}: {
  customers: CustomerListItem[];
  currency: string;
}) {
  const columns: DataTableColumn<CustomerListItem>[] = [
    {
      key: "customer",
      label: "Customer",
      defaultWidth: 0.25,
      minWidth: 140,
      sortable: true,
      sortValue: (customer) => customer.name,
      render: (customer) => (
        <>
          <Link
            href={`/customers/${customer.id}`}
            title={customer.name}
            className="block truncate font-medium text-foreground underline-offset-4 hover:underline"
          >
            {customer.name}
          </Link>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {customer.contactName || "No contact person"}
          </div>
        </>
      ),
    },
    {
      key: "email",
      label: "Email",
      defaultWidth: 0.25,
      minWidth: 140,
      sortable: true,
      sortValue: (customer) => customer.email,
      render: (customer) =>
        customer.email ? (
          <span className="block truncate" title={customer.email}>
            {customer.email}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "phone",
      label: "Phone",
      defaultWidth: 0.18,
      minWidth: 112,
      sortable: true,
      sortValue: (customer) => customer.phone,
      render: (customer) => (
        <span className="block truncate whitespace-nowrap text-muted-foreground" title={customer.phone}>
          {customer.phone || "—"}
        </span>
      ),
    },
    {
      key: "invoices",
      label: "Inv.",
      sortLabel: "invoice count",
      defaultWidth: 0.09,
      minWidth: 62,
      sortable: true,
      sortValue: (customer) => customer.invoiceCount,
      render: (customer) => (
        <span className="block tabular-nums">{customer.invoiceCount}</span>
      ),
    },
    {
      key: "outstanding",
      label: "Outstanding",
      defaultWidth: 0.165,
      minWidth: 108,
      align: "right",
      sortable: true,
      sortValue: (customer) => customer.outstandingCents,
      render: (customer) => (
        <span
          className={cn(
            "block truncate font-medium tabular-nums",
            customer.outstandingCents > 0 ? "text-foreground" : "text-muted-foreground",
          )}
          title={
            customer.outstandingCents > 0
              ? formatMoney(customer.outstandingCents, currency)
              : "Nothing outstanding"
          }
        >
          {customer.outstandingCents > 0
            ? formatMoney(customer.outstandingCents, currency)
            : "—"}
        </span>
      ),
    },
    {
      key: "action",
      label: "",
      defaultWidth: 0.065,
      minWidth: 44,
      align: "center",
      render: (customer) => (
        <CustomerDialog
          mode="edit"
          customer={customer}
          trigger={
            <Button variant="ghost" size="icon-xs" aria-label={`Edit ${customer.name}`}>
              <Pencil />
            </Button>
          }
        />
      ),
    },
  ];

  return (
    <DataTable
      tableId="customers"
      ariaLabel="Customers"
      columns={columns}
      rows={customers}
      getRowKey={(customer) => customer.id}
    />
  );
}
