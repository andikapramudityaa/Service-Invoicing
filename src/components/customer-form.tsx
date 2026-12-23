"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createCustomerAction, updateCustomerAction } from "@/lib/actions/customers";
import type { CustomerInput } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FormError } from "@/components/form-feedback";

const EMPTY_CUSTOMER: CustomerInput = {
  name: "",
  contactName: "",
  email: "",
  phone: "",
  billingAddress: "",
  notes: "",
};

export function CustomerForm({
  mode,
  customerId,
  initial,
  variant = "page",
  onCancel,
  onSaved,
}: {
  mode: "new" | "edit";
  customerId?: number;
  initial?: CustomerInput;
  variant?: "page" | "dialog";
  onCancel?: () => void;
  onSaved?: (id: number) => void;
}) {
  const router = useRouter();
  const [values, setValues] = React.useState<CustomerInput>(initial ?? EMPTY_CUSTOMER);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [pending, startTransition] = React.useTransition();
  const inDialog = variant === "dialog";

  function update<K extends keyof CustomerInput>(key: K, value: CustomerInput[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      try {
        const result =
          mode === "new"
            ? await createCustomerAction(values)
            : await updateCustomerAction(customerId ?? 0, values);
        if (!result.ok) {
          setError(result.error);
          setFieldErrors(result.fieldErrors ?? {});
          return;
        }
        toast.success(result.message ?? "Saved.");
        if (onSaved) {
          const savedId = mode === "new" ? result.data?.id : customerId;
          if (savedId) {
            onSaved(savedId);
          } else {
            router.refresh();
          }
          return;
        }
        if (mode === "new" && result.data) {
          router.push(`/customers/${result.data.id}`);
        } else {
          router.refresh();
        }
      } catch {
        setError("Could not save the customer. Please try again.");
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={cn("flex flex-col", inDialog ? "min-h-0 flex-1 gap-0" : "gap-5")}
    >
      <div
        className={cn(
          "flex flex-col",
          inDialog
            ? "min-h-0 flex-1 gap-4 overflow-y-auto px-5 py-5 sm:px-6"
            : "gap-5",
        )}
      >
        <FormError error={error} />

        <div
          className={cn(
            "grid gap-4 sm:grid-cols-2",
            !inDialog && "rounded-xl border border-border bg-card p-5 sm:p-6",
          )}
        >
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="customer-name">Customer name</Label>
            <Input
              id="customer-name"
              value={values.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="e.g. Harbor & Co."
              autoComplete="organization"
              autoFocus
              disabled={pending}
              aria-invalid={fieldErrors.name?.length ? true : undefined}
              aria-describedby={fieldErrors.name?.length ? "customer-name-error" : undefined}
            />
            <FieldError id="customer-name-error" messages={fieldErrors.name} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-contact">Contact person</Label>
            <Input
              id="customer-contact"
              value={values.contactName}
              onChange={(event) => update("contactName", event.target.value)}
              placeholder="Optional"
              autoComplete="name"
              disabled={pending}
              aria-invalid={fieldErrors.contactName?.length ? true : undefined}
            />
            <FieldError messages={fieldErrors.contactName} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-email">Email</Label>
            <Input
              id="customer-email"
              type="email"
              value={values.email}
              onChange={(event) => update("email", event.target.value)}
              placeholder="billing@company.com"
              autoComplete="email"
              disabled={pending}
              aria-invalid={fieldErrors.email?.length ? true : undefined}
              aria-describedby={fieldErrors.email?.length ? "customer-email-error" : undefined}
            />
            <FieldError id="customer-email-error" messages={fieldErrors.email} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-phone">Phone</Label>
            <Input
              id="customer-phone"
              type="tel"
              value={values.phone}
              onChange={(event) => update("phone", event.target.value)}
              placeholder="Optional"
              autoComplete="tel"
              disabled={pending}
              aria-invalid={fieldErrors.phone?.length ? true : undefined}
            />
            <FieldError messages={fieldErrors.phone} />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="customer-address">Billing address</Label>
            <Textarea
              id="customer-address"
              value={values.billingAddress}
              onChange={(event) => update("billingAddress", event.target.value)}
              placeholder={"Street address\nCity, State Postal code\nCountry"}
              rows={3}
              disabled={pending}
              aria-invalid={fieldErrors.billingAddress?.length ? true : undefined}
            />
            <FieldError messages={fieldErrors.billingAddress} />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="customer-notes">Notes</Label>
            <Textarea
              id="customer-notes"
              value={values.notes}
              onChange={(event) => update("notes", event.target.value)}
              placeholder="Internal notes about this customer (optional)"
              rows={2}
              disabled={pending}
              aria-invalid={fieldErrors.notes?.length ? true : undefined}
            />
            <FieldError messages={fieldErrors.notes} />
          </div>
        </div>
      </div>

      <div
        className={cn(
          "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
          inDialog && "flex-none border-t border-border bg-muted/50 px-5 py-4 sm:px-6",
        )}
      >
        {inDialog ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        ) : (
          <Button asChild variant="outline" disabled={pending}>
            <Link href="/customers">Cancel</Link>
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending ? "Saving…" : mode === "new" ? "Create customer" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
