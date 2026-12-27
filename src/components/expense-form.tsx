"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  createExpenseAction,
  updateExpenseAction,
} from "@/lib/actions/expenses";
import { getCurrencySymbol, parseMoneyToCents } from "@/lib/format";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  type ExpenseCategory,
  type ExpensePaymentMethod,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FormError } from "@/components/form-feedback";

export interface ExpenseFormInitial {
  spentOn: string;
  vendor: string;
  category: ExpenseCategory;
  description: string;
  amount: string;
  paymentMethod: ExpensePaymentMethod;
  reference: string;
}

export function ExpenseForm({
  mode,
  expenseId,
  currency,
  today,
  initial,
  onCancel,
  onSaved,
}: {
  mode: "new" | "edit";
  expenseId?: number;
  currency: string;
  today: string;
  initial?: ExpenseFormInitial;
  onCancel: () => void;
  onSaved: (id: number) => void;
}) {
  const router = useRouter();
  const [values, setValues] = React.useState<ExpenseFormInitial>(
    initial ?? {
      spentOn: today,
      vendor: "",
      category: "Software",
      description: "",
      amount: "",
      paymentMethod: "Card",
      reference: "",
    },
  );
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [pending, startTransition] = React.useTransition();
  const currencySymbol = getCurrencySymbol(currency);

  function update<K extends keyof ExpenseFormInitial>(key: K, value: ExpenseFormInitial[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const amountCents = parseMoneyToCents(values.amount);
    if (amountCents === null) {
      setFieldErrors({ amount: ["Enter a valid amount, for example 45.00."] });
      setError("Please check the highlighted fields.");
      return;
    }

    startTransition(async () => {
      try {
        const payload = {
          spentOn: values.spentOn,
          vendor: values.vendor,
          category: values.category,
          description: values.description,
          amountCents,
          paymentMethod: values.paymentMethod,
          reference: values.reference,
        };
        const result =
          mode === "new"
            ? await createExpenseAction(payload)
            : await updateExpenseAction(expenseId ?? 0, payload);
        if (!result.ok) {
          const mapped = { ...(result.fieldErrors ?? {}) };
          if (mapped.amountCents) {
            mapped.amount = mapped.amountCents;
            delete mapped.amountCents;
          }
          setError(result.error);
          setFieldErrors(mapped);
          return;
        }
        toast.success(result.message ?? "Saved.");
        const savedId = mode === "new" ? result.data?.id : expenseId;
        if (savedId) {
          onSaved(savedId);
        } else {
          router.refresh();
        }
      } catch {
        setError("Could not save the expense. Please try again.");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col gap-0">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        <FormError error={error} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expense-vendor">Payee / vendor</Label>
            <Input
              id="expense-vendor"
              value={values.vendor}
              onChange={(event) => update("vendor", event.target.value)}
              placeholder="e.g. Figma"
              autoFocus
              disabled={pending}
              aria-invalid={fieldErrors.vendor?.length ? true : undefined}
              aria-describedby={fieldErrors.vendor?.length ? "expense-vendor-error" : undefined}
            />
            <FieldError id="expense-vendor-error" messages={fieldErrors.vendor} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expense-category">Category</Label>
            <Select
              value={values.category}
              onValueChange={(value) => update("category", value as ExpenseCategory)}
              disabled={pending}
            >
              <SelectTrigger
                id="expense-category"
                className="w-full"
                aria-invalid={fieldErrors.category?.length ? true : undefined}
              >
                <SelectValue placeholder="Choose a category" />
              </SelectTrigger>
              <SelectContent position="popper">
                {EXPENSE_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError messages={fieldErrors.category} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expense-spent-on">Spent on</Label>
            <Input
              id="expense-spent-on"
              type="date"
              value={values.spentOn}
              onChange={(event) => update("spentOn", event.target.value)}
              disabled={pending}
              aria-invalid={fieldErrors.spentOn?.length ? true : undefined}
              aria-describedby={fieldErrors.spentOn?.length ? "expense-spent-on-error" : undefined}
            />
            <FieldError id="expense-spent-on-error" messages={fieldErrors.spentOn} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expense-amount">Amount</Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                {currencySymbol}
              </span>
              <Input
                id="expense-amount"
                value={values.amount}
                onChange={(event) => update("amount", event.target.value)}
                inputMode="decimal"
                placeholder="0.00"
                className="pl-7 text-right tabular-nums"
                disabled={pending}
                aria-invalid={fieldErrors.amount?.length ? true : undefined}
                aria-describedby={fieldErrors.amount?.length ? "expense-amount-error" : undefined}
              />
            </div>
            <FieldError id="expense-amount-error" messages={fieldErrors.amount} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expense-payment-method">Payment method</Label>
            <Select
              value={values.paymentMethod}
              onValueChange={(value) => update("paymentMethod", value as ExpensePaymentMethod)}
              disabled={pending}
            >
              <SelectTrigger
                id="expense-payment-method"
                className="w-full"
                aria-invalid={fieldErrors.paymentMethod?.length ? true : undefined}
              >
                <SelectValue placeholder="Choose a payment method" />
              </SelectTrigger>
              <SelectContent position="popper">
                {EXPENSE_PAYMENT_METHODS.map((method) => (
                  <SelectItem key={method} value={method}>
                    {method}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError messages={fieldErrors.paymentMethod} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expense-reference">Reference</Label>
            <Input
              id="expense-reference"
              value={values.reference}
              onChange={(event) => update("reference", event.target.value)}
              placeholder="Optional"
              disabled={pending}
              aria-invalid={fieldErrors.reference?.length ? true : undefined}
            />
            <FieldError messages={fieldErrors.reference} />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="expense-description">Description</Label>
            <Textarea
              id="expense-description"
              value={values.description}
              onChange={(event) => update("description", event.target.value)}
              placeholder="What was this expense for? (optional)"
              rows={3}
              disabled={pending}
              aria-invalid={fieldErrors.description?.length ? true : undefined}
            />
            <FieldError messages={fieldErrors.description} />
          </div>

          <p className="text-xs leading-5 text-muted-foreground sm:col-span-2">
            Expenses count toward cashflow on their spent date.
          </p>
        </div>
      </div>

      <div className="flex flex-none flex-col-reverse gap-2 border-t border-border bg-muted/50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending ? "Saving…" : mode === "new" ? "Add expense" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
