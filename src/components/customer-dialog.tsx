"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { setCustomerArchivedAction } from "@/lib/actions/customers";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CustomerForm } from "@/components/customer-form";

export interface CustomerDialogData {
  id: number;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  billingAddress: string;
  notes: string;
  archived: boolean;
}

export function CustomerDialog({
  mode,
  customer,
  trigger,
}: {
  mode: "new" | "edit";
  customer?: CustomerDialogData;
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [archivePending, startArchive] = React.useTransition();
  const isEdit = mode === "edit";

  function toggleArchived() {
    if (!customer) return;
    startArchive(async () => {
      try {
        const result = await setCustomerArchivedAction(customer.id, !customer.archived);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success(
          result.message ?? (customer.archived ? "Customer restored." : "Customer archived."),
        );
        setOpen(false);
        router.refresh();
      } catch {
        toast.error("Could not update the customer. Please try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        showCloseButton={true}
        className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:w-full sm:max-w-2xl"
      >
        <DialogHeader className="flex flex-none flex-col gap-3 border-b border-border py-4 pr-14 pl-5 sm:flex-row sm:items-start sm:justify-between sm:pr-14 sm:pl-6">
          <div className="min-w-0">
            <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">
              {isEdit ? "Edit customer" : "New customer"}
            </DialogTitle>
            <DialogDescription className="mt-1">
              {isEdit
                ? "Update contact and billing details. Existing finalized invoices keep their snapshots."
                : "Add a person or business you invoice. They become available on new invoices immediately."}
            </DialogDescription>
          </div>
          {isEdit && customer ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit shrink-0"
              onClick={toggleArchived}
              disabled={archivePending}
            >
              {archivePending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : customer.archived ? (
                <RotateCcw />
              ) : (
                <Archive />
              )}
              {archivePending
                ? customer.archived
                  ? "Restoring…"
                  : "Archiving…"
                : customer.archived
                  ? "Restore"
                  : "Archive"}
            </Button>
          ) : null}
        </DialogHeader>
        <CustomerForm
          variant="dialog"
          mode={mode}
          customerId={customer?.id}
          initial={
            customer
              ? {
                  name: customer.name,
                  contactName: customer.contactName,
                  email: customer.email,
                  phone: customer.phone,
                  billingAddress: customer.billingAddress,
                  notes: customer.notes,
                }
              : undefined
          }
          onCancel={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
