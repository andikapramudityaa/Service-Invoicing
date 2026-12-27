"use client";

import { Pencil } from "lucide-react";
import type { ExpenseListItem } from "@/lib/cashflow";
import { formatDate, formatMoney } from "@/lib/format";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { ExpenseDialog } from "@/components/expense-dialog";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";

export function ExpenseTable({
  expenses,
  currency,
}: {
  expenses: ExpenseListItem[];
  currency: string;
}) {
  const columns: DataTableColumn<ExpenseListItem>[] = [
    {
      key: "date",
      label: "Date",
      defaultWidth: 0.12,
      minWidth: 96,
      sortable: true,
      sortValue: (expense) => expense.spentOn,
      render: (expense) => (
        <span className="block whitespace-nowrap">{formatDate(expense.spentOn)}</span>
      ),
    },
    {
      key: "payee",
      label: "Payee",
      defaultWidth: 0.29,
      minWidth: 170,
      sortable: true,
      sortValue: (expense) => expense.vendor,
      render: (expense) => (
        <>
          <div className="truncate font-medium text-foreground" title={expense.vendor}>
            {expense.vendor}
          </div>
          <div
            className="mt-0.5 truncate text-xs text-muted-foreground"
            title={expense.description || undefined}
          >
            {expense.description || "—"}
          </div>
        </>
      ),
    },
    {
      key: "category",
      label: "Category",
      defaultWidth: 0.15,
      minWidth: 104,
      sortable: true,
      sortValue: (expense) => expense.category,
      render: (expense) => (
        <StatusBadge tone="outline" className="px-2.5">
          {expense.category}
        </StatusBadge>
      ),
    },
    {
      key: "payment",
      label: "Payment",
      defaultWidth: 0.18,
      minWidth: 122,
      sortable: true,
      sortValue: (expense) => expense.paymentMethod,
      render: (expense) => (
        <>
          <div className="truncate text-foreground" title={expense.paymentMethod}>
            {expense.paymentMethod}
          </div>
          <div
            className="mt-0.5 truncate text-xs text-muted-foreground"
            title={expense.reference || undefined}
          >
            {expense.reference || "—"}
          </div>
        </>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      defaultWidth: 0.13,
      minWidth: 104,
      align: "right",
      sortable: true,
      sortValue: (expense) => expense.amountCents,
      render: (expense) => (
        <span className="block whitespace-nowrap font-medium tabular-nums">
          {formatMoney(expense.amountCents, currency)}
        </span>
      ),
    },
    {
      key: "action",
      label: "",
      defaultWidth: 0.065,
      minWidth: 44,
      align: "center",
      render: (expense) => (
        <ExpenseDialog
          mode="edit"
          expense={expense}
          currency={currency}
          today={expense.spentOn}
          trigger={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Edit expense from ${expense.vendor}`}
            >
              <Pencil />
            </Button>
          }
        />
      ),
    },
  ];

  return (
    <DataTable
      tableId="expenses"
      ariaLabel="Expenses"
      columns={columns}
      rows={expenses}
      getRowKey={(expense) => expense.id}
    />
  );
}
