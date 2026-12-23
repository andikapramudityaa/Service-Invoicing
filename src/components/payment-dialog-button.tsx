"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { recordPaymentAction } from "@/lib/actions/invoices";
import {
  centsToInput,
  formatMoney,
  getCurrencySymbol,
  isValidDateOnly,
  parseMoneyToCents,
} from "@/lib/format";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function PaymentDialogButton({
  invoiceId,
  invoiceNumber,
  balanceCents,
  currency,
  today,
  label = "Record payment",
  variant = "default",
  size = "default",
  className,
}: {
  invoiceId: number;
  invoiceNumber: string | null;
  balanceCents: number;
  currency: string;
  today: string;
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
}) {
  const router = useRouter();
  const idBase = React.useId();
  const [open, setOpen] = React.useState(false);
  const [amount, setAmount] = React.useState(centsToInput(balanceCents));
  const [paidOn, setPaidOn] = React.useState(today);
  const [method, setMethod] = React.useState<PaymentMethod>("Bank transfer");
  const [reference, setReference] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const currencySymbol = getCurrencySymbol(currency);
  const disabled = balanceCents <= 0;

  function resetForm() {
    setAmount(centsToInput(balanceCents));
    setPaidOn(today);
    setMethod("Bank transfer");
    setReference("");
    setError(null);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const amountCents = parseMoneyToCents(amount);
    if (amountCents === null || amountCents <= 0) {
      setError("Enter a payment amount greater than zero.");
      return;
    }
    if (amountCents > balanceCents) {
      setError(`Payment cannot exceed the remaining balance of ${formatMoney(balanceCents, currency)}.`);
      return;
    }
    if (!isValidDateOnly(paidOn)) {
      setError("Enter a valid payment date.");
      return;
    }

    startTransition(async () => {
      try {
        const result = await recordPaymentAction({
          invoiceId,
          payment: {
            amountCents,
            paidOn,
            method,
            reference: reference.trim(),
          },
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success(result.message ?? "Payment recorded.");
        setOpen(false);
        router.refresh();
      } catch {
        setError("Could not record the payment. Please try again.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={variant}
          size={size}
          className={className}
          disabled={disabled}
          onClick={() => {
            resetForm();
            setOpen(true);
          }}
        >
          <CreditCard />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="flex max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[480px]"
        showCloseButton={false}
      >
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="border-b border-border px-6 py-5">
            <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">
              Record payment
            </DialogTitle>
            <DialogDescription>
              {invoiceNumber ? `Add a payment for ${invoiceNumber}. ` : ""}
              The remaining balance is{" "}
              <span className="font-medium text-foreground">
                {formatMoney(balanceCents, currency)}
              </span>
              .
            </DialogDescription>
          </DialogHeader>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
            {error ? (
              <div
                role="alert"
                className="motion-notice rounded-[10px] border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-sm text-status-danger-fg"
              >
                {error}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${idBase}-amount`}>Amount</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                    {currencySymbol}
                  </span>
                  <Input
                    id={`${idBase}-amount`}
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    inputMode="decimal"
                    autoComplete="off"
                    className="pl-7 text-right tabular-nums"
                    disabled={pending}
                    aria-invalid={error?.toLowerCase().includes("amount") || error?.toLowerCase().includes("exceed") ? true : undefined}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Enter a smaller amount for a partial payment.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${idBase}-date`}>Payment date</Label>
                <Input
                  id={`${idBase}-date`}
                  type="date"
                  value={paidOn}
                  onChange={(event) => setPaidOn(event.target.value)}
                  disabled={pending}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${idBase}-method`}>Method</Label>
                <Select
                  value={method}
                  onValueChange={(value) => setMethod(value as PaymentMethod)}
                  disabled={pending}
                >
                  <SelectTrigger id={`${idBase}-method`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {PAYMENT_METHODS.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${idBase}-ref`}>Reference</Label>
                <Input
                  id={`${idBase}-ref`}
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="Optional"
                  disabled={pending}
                  maxLength={120}
                />
              </div>
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 flex flex-none flex-row justify-end gap-2 rounded-b-xl border-t border-border bg-muted/50 px-6 py-4">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              {pending ? "Recording…" : "Record payment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
