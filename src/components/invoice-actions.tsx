"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Ban, Ellipsis, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteDraftAction,
  deletePaymentAction,
  voidInvoiceAction,
} from "@/lib/actions/invoices";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function InvoiceMenu({ invoiceId }: { invoiceId: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function handleVoid(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (reason.trim().length < 3) {
      setError("Add a short reason for voiding this invoice.");
      return;
    }
    startTransition(async () => {
      try {
        const result = await voidInvoiceAction({ id: invoiceId, reason: reason.trim() });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success(result.message ?? "Invoice voided.");
        setOpen(false);
        setReason("");
        router.refresh();
      } catch {
        setError("Could not void the invoice. Please try again.");
      }
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="More invoice actions">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem
            variant="destructive"
            onSelect={(event) => {
              event.preventDefault();
              setOpen(true);
            }}
          >
            <Ban />
            Void invoice
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!pending) {
            setOpen(next);
            if (!next) {
              setError(null);
              setReason("");
            }
          }
        }}
      >
        <AlertDialogContent className="gap-5 p-6 sm:max-w-[460px]">
          <form onSubmit={handleVoid} className="flex flex-col gap-5" noValidate>
            <AlertDialogHeader className="gap-2">
              <AlertDialogTitle className="text-lg font-semibold tracking-[-0.01em]">
                Void this invoice?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Voiding keeps the invoice number for your records but removes it from outstanding
                totals. It cannot be undone. To bill again, create a new invoice.
              </AlertDialogDescription>
            </AlertDialogHeader>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="void-reason">Reason for voiding</Label>
              <Textarea
                id="void-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="For example: Issued with the wrong customer."
                disabled={pending}
                aria-invalid={error ? true : undefined}
                className="min-h-20"
              />
            </div>

            {error ? (
              <p role="alert" className="motion-notice text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <AlertDialogFooter className="mx-0 mb-0 gap-2 rounded-none border-0 bg-transparent p-0 sm:flex-row sm:justify-end">
              <AlertDialogCancel type="button" disabled={pending}>
                Cancel
              </AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Ban />}
                {pending ? "Voiding…" : "Void invoice"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function DeletePaymentButton({
  paymentId,
  invoiceId,
  amountLabel,
}: {
  paymentId: number;
  invoiceId: number;
  amountLabel: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function handleRemove() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await deletePaymentAction({ id: paymentId, invoiceId });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success(result.message ?? "Payment removed.");
        setOpen(false);
        router.refresh();
      } catch {
        setError("Could not remove the payment. Please try again.");
      }
    });
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => setOpen(true)}
        aria-label={`Remove payment of ${amountLabel}`}
        title="Remove payment"
      >
        <Trash2 />
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!pending) {
            setOpen(next);
            if (!next) setError(null);
          }
        }}
      >
        <AlertDialogContent className="gap-5 p-6 sm:max-w-[440px]">
          <AlertDialogHeader className="gap-2">
            <AlertDialogTitle className="text-lg font-semibold tracking-[-0.01em]">
              Remove this payment?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes {amountLabel} from the invoice and recalculates the balance and payment
              status. This action cannot be undone.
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
            <Button type="button" variant="destructive" onClick={handleRemove} disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 />}
              {pending ? "Removing…" : "Remove payment"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function DeleteDraftButton({ invoiceId }: { invoiceId: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteDraftAction({ id: invoiceId });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success(result.message ?? "Draft deleted.");
        setOpen(false);
        router.push("/invoices");
        router.refresh();
      } catch {
        setError("Could not delete the draft. Please try again.");
      }
    });
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        aria-label="Delete draft"
        title="Delete draft"
        className="text-muted-foreground hover:text-destructive"
      >
        <Trash2 />
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!pending) {
            setOpen(next);
            if (!next) setError(null);
          }
        }}
      >
        <AlertDialogContent className="gap-5 p-6 sm:max-w-[440px]">
          <AlertDialogHeader className="gap-2">
            <AlertDialogTitle className="text-lg font-semibold tracking-[-0.01em]">
              Delete this draft?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The draft and its line items will be permanently deleted. This cannot be undone.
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
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 />}
              {pending ? "Deleting…" : "Delete draft"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
