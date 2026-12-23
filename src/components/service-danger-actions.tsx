"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteServiceAction,
  setServiceArchivedAction,
} from "@/lib/actions/services";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function ServiceDangerActions({
  serviceId,
  serviceName,
  archived,
}: {
  serviceId: number;
  serviceName: string;
  archived: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function toggleArchived() {
    startTransition(async () => {
      const result = await setServiceArchivedAction(serviceId, !archived);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Service updated.");
      router.refresh();
    });
  }

  function deleteService() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteServiceAction(serviceId);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success(result.message ?? "Service deleted.");
        setConfirmDelete(false);
        router.push("/services");
        router.refresh();
      } catch {
        setError("Could not delete the service. Please try again.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-sm font-medium text-foreground">
          {archived ? "Restore service" : "Archive service"}
        </div>
        <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
          {archived
            ? "Restoring makes this service available when adding invoice lines again."
            : "Archiving hides this service from the invoice editor. Existing invoices are unaffected."}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={toggleArchived} disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : archived ? <RotateCcw /> : <Archive />}
          {archived ? "Restore" : "Archive"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:bg-status-danger-bg hover:text-destructive"
          onClick={() => setConfirmDelete(true)}
          disabled={pending}
        >
          <Trash2 />
          Delete
        </Button>
      </div>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(next) => {
          if (!pending) {
            setConfirmDelete(next);
            if (!next) setError(null);
          }
        }}
      >
        <AlertDialogContent className="gap-5 p-6 sm:max-w-[440px]">
          <AlertDialogHeader className="gap-2">
            <AlertDialogTitle className="text-lg font-semibold tracking-[-0.01em]">
              Delete {serviceName}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the service. Services used on invoices cannot be deleted —
              archive them instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error ? (
            <p role="alert" className="motion-notice text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <AlertDialogFooter className="mx-0 mb-0 gap-2 rounded-none border-0 bg-transparent p-0 sm:flex-row sm:justify-end">
            <AlertDialogCancel type="button" disabled={pending}>
              Cancel
            </AlertDialogCancel>
            <Button type="button" variant="destructive" onClick={deleteService} disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 />}
              {pending ? "Deleting…" : "Delete service"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
