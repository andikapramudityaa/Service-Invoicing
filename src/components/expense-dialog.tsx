"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteExpenseAction } from "@/lib/actions/expenses";
import { centsToInput } from "@/lib/format";
import type { ExpenseListItem } from "@/lib/cashflow";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ExpenseForm, type ExpenseFormInitial } from "@/components/expense-form";

export function ExpenseDialog({
  mode,
  expense,
  currency,
  today,
  trigger,
}: {
  mode: "new" | "edit";
  expense?: ExpenseListItem;
  currency: string;
  today: string;
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [deletePending, startDelete] = React.useTransition();
  const isEdit = mode === "edit";

  const initial: ExpenseFormInitial | undefined = expense
    ? {
        spentOn: expense.spentOn,
        vendor: expense.vendor,
        category: expense.category,
        description: expense.description,
        amount: centsToInput(expense.amountCents),
        paymentMethod: expense.paymentMethod,
        reference: expense.reference,
      }
    : undefined;

  function handleDelete() {
    if (!expense) return;
    setDeleteError(null);
    startDelete(async () => {
      try {
        const result = await deleteExpenseAction(expense.id);
        if (!result.ok) {
          setDeleteError(result.error);
          return;
        }
        toast.success(result.message ?? "Expense deleted.");
        setConfirmDelete(false);
        setOpen(false);
        router.refresh();
      } catch {
        setDeleteError("Could not delete the expense. Please try again.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && deletePending) return;
        setOpen(next);
        if (!next) {
          setConfirmDelete(false);
          setDeleteError(null);
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        showCloseButton={true}
        className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:w-full sm:max-w-2xl"
      >
        <DialogHeader className="flex flex-none flex-col gap-3 border-b border-border py-4 pr-14 pl-5 sm:flex-row sm:items-start sm:justify-between sm:pr-14 sm:pl-6">
          <div className="min-w-0">
            <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">
              {isEdit ? "Edit expense" : "New expense"}
            </DialogTitle>
            <DialogDescription className="mt-1">
              {isEdit
                ? "Update this expense. Cashflow totals recalculate for its month."
                : "Record a business expense to see how it affects your cashflow."}
            </DialogDescription>
          </div>
          {isEdit && expense ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit shrink-0 text-destructive hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
              disabled={deletePending}
            >
              <Trash2 />
              Delete
            </Button>
          ) : null}
        </DialogHeader>
        <ExpenseForm
          mode={mode}
          expenseId={expense?.id}
          currency={currency}
          today={today}
          initial={initial}
          onCancel={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      </DialogContent>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(next) => {
          if (!deletePending) {
            setConfirmDelete(next);
            if (!next) setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent className="gap-5 p-6 sm:max-w-[440px]">
          <AlertDialogHeader className="gap-2">
            <AlertDialogTitle className="text-lg font-semibold tracking-[-0.01em]">
              Delete expense from {expense?.vendor}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the expense and recalculates cashflow for its month.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? (
            <p role="alert" className="motion-notice text-sm text-destructive">
              {deleteError}
            </p>
          ) : null}
          <AlertDialogFooter className="mx-0 mb-0 gap-2 rounded-none border-0 bg-transparent p-0 sm:flex-row sm:justify-end">
            <AlertDialogCancel type="button" disabled={deletePending}>
              Cancel
            </AlertDialogCancel>
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={deletePending}>
              {deletePending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 />}
              {deletePending ? "Deleting…" : "Delete expense"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
