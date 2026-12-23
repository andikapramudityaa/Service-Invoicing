"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { setServiceArchivedAction } from "@/lib/actions/services";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ServiceForm, type ServiceFormInitial } from "@/components/service-form";
import { bpsToPercentInput, centsToInput } from "@/lib/format";

export interface ServiceDialogData {
  id: number;
  name: string;
  description: string;
  unit: string;
  defaultUnitPriceCents: number;
  defaultTaxRateBps: number;
  archived: boolean;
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
  const [archivePending, startArchive] = React.useTransition();
  const isEdit = mode === "edit";

  function toggleArchived() {
    if (!service) return;
    startArchive(async () => {
      try {
        const result = await setServiceArchivedAction(service.id, !service.archived);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success(
          result.message ?? (service.archived ? "Service restored." : "Service archived."),
        );
        setOpen(false);
        router.refresh();
      } catch {
        toast.error("Could not update the service. Please try again.");
      }
    });
  }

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
        <DialogHeader className="flex flex-none flex-col gap-3 border-b border-border py-4 pr-14 pl-5 sm:flex-row sm:items-start sm:justify-between sm:pr-14 sm:pl-6">
          <div className="min-w-0">
            <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">
              {isEdit ? "Edit service" : "New service"}
            </DialogTitle>
            <DialogDescription className="mt-1">
              {isEdit
                ? "Update the defaults for future invoice lines. Existing invoices are not changed."
                : "Set a default price and tax rate so this service can be added to invoices in one click."}
            </DialogDescription>
          </div>
          {isEdit && service ? (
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
              ) : service.archived ? (
                <RotateCcw />
              ) : (
                <Archive />
              )}
              {archivePending
                ? service.archived
                  ? "Restoring…"
                  : "Archiving…"
                : service.archived
                  ? "Restore"
                  : "Archive"}
            </Button>
          ) : null}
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
