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
import { ServiceForm, type ServiceFormInitial } from "@/components/service-form";
import { bpsToPercentInput, centsToInput } from "@/lib/format";

export interface ServiceDialogData {
  id: number;
  name: string;
  description: string;
  unit: string;
  defaultUnitPriceCents: number;
  defaultTaxRateBps: number;
}

export function ServiceDialog({
  mode,
  service,
  currency,
  trigger,
}: {
  mode: "new" | "edit";
  service?: ServiceDialogData;
  currency: string;
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const isEdit = mode === "edit";

  const initial: ServiceFormInitial | undefined = service
    ? {
        name: service.name,
        description: service.description,
        unit: service.unit,
        defaultUnitPrice: centsToInput(service.defaultUnitPriceCents),
        defaultTaxRate: bpsToPercentInput(service.defaultTaxRateBps),
      }
    : undefined;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        showCloseButton={true}
        className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:w-full sm:max-w-2xl"
      >
        <DialogHeader className="flex-none border-b border-border px-5 py-4 pr-12 sm:px-6">
          <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">
            {isEdit ? "Edit service" : "New service"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the defaults for future invoice lines. Existing invoices are not changed."
              : "Set a default price and tax rate so this service can be added to invoices in one click."}
          </DialogDescription>
        </DialogHeader>
        <ServiceForm
          variant="dialog"
          mode={mode}
          serviceId={service?.id}
          currency={currency}
          initial={initial}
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
