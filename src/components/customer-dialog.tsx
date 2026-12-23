"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        showCloseButton={true}
        className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:w-full sm:max-w-2xl"
      >
        <DialogHeader className="flex-none border-b border-border px-5 py-4 pr-12 sm:px-6">
          <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">
            {isEdit ? "Edit customer" : "New customer"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update contact and billing details. Existing finalized invoices keep their snapshots."
              : "Add a person or business you invoice. They become available on new invoices immediately."}
          </DialogDescription>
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
