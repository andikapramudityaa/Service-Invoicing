"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  createServiceAction,
  updateServiceAction,
} from "@/lib/actions/services";
import {
  getCurrencySymbol,
  parseMoneyToCents,
  parseTaxRateToBps,
} from "@/lib/format";
import { SERVICE_UNITS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FieldError, FormError } from "@/components/form-feedback";

export interface ServiceFormInitial {
  name: string;
  description: string;
  unit: string;
  defaultUnitPrice: string;
  defaultTaxRate: string;
}

export function ServiceForm({
  mode,
  serviceId,
  currency,
  initial,
  variant = "page",
  onCancel,
  onSaved,
}: {
  mode: "new" | "edit";
  serviceId?: number;
  currency: string;
  initial?: ServiceFormInitial;
  variant?: "page" | "dialog";
  onCancel?: () => void;
  onSaved?: (id: number) => void;
}) {
  const router = useRouter();
  const [values, setValues] = React.useState<ServiceFormInitial>(
    initial ?? {
      name: "",
      description: "",
      unit: "Hour",
      defaultUnitPrice: "",
      defaultTaxRate: "0",
    },
  );
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [pending, startTransition] = React.useTransition();
  const inDialog = variant === "dialog";
  const currencySymbol = getCurrencySymbol(currency);
  const unitOptions = SERVICE_UNITS.includes(values.unit as (typeof SERVICE_UNITS)[number])
    ? [...SERVICE_UNITS]
    : [values.unit, ...SERVICE_UNITS];

  function update<K extends keyof ServiceFormInitial>(key: K, value: ServiceFormInitial[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const priceCents = parseMoneyToCents(values.defaultUnitPrice);
    const taxBps = parseTaxRateToBps(values.defaultTaxRate);
    const nextErrors: Record<string, string[]> = {};
    if (priceCents === null) nextErrors.price = ["Enter a valid default price, for example 120.00."];
    if (taxBps === null) nextErrors.tax = ["Enter a tax rate between 0 and 100."];
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Please check the highlighted fields.");
      return;
    }

    startTransition(async () => {
      try {
        const payload = {
          name: values.name,
          description: values.description,
          unit: values.unit,
          defaultUnitPriceCents: priceCents as number,
          defaultTaxRateBps: taxBps as number,
        };
        const result =
          mode === "new"
            ? await createServiceAction(payload)
            : await updateServiceAction(serviceId ?? 0, payload);
        if (!result.ok) {
          const mapped: Record<string, string[]> = { ...(result.fieldErrors ?? {}) };
          if (mapped.defaultUnitPriceCents) {
            mapped.price = mapped.defaultUnitPriceCents;
            delete mapped.defaultUnitPriceCents;
          }
          if (mapped.defaultTaxRateBps) {
            mapped.tax = mapped.defaultTaxRateBps;
            delete mapped.defaultTaxRateBps;
          }
          setError(result.error);
          setFieldErrors(mapped);
          return;
        }
        toast.success(result.message ?? "Saved.");
        if (onSaved) {
          const savedId = mode === "new" ? result.data?.id : serviceId;
          if (savedId) {
            onSaved(savedId);
          } else {
            router.refresh();
          }
          return;
        }
        if (mode === "new" && result.data) {
          router.push(`/services/${result.data.id}`);
        } else {
          router.refresh();
        }
      } catch {
        setError("Could not save the service. Please try again.");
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
            "flex flex-col gap-4",
            !inDialog && "rounded-xl border border-border bg-card p-5 sm:p-6",
          )}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="service-name">Service name</Label>
            <Input
              id="service-name"
              value={values.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="e.g. Design system audit"
              autoFocus
              disabled={pending}
              aria-invalid={fieldErrors.name?.length ? true : undefined}
              aria-describedby={fieldErrors.name?.length ? "service-name-error" : undefined}
            />
            <FieldError id="service-name-error" messages={fieldErrors.name} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="service-description">Description</Label>
            <Textarea
              id="service-description"
              value={values.description}
              onChange={(event) => update("description", event.target.value)}
              placeholder="A short description shown on invoices (optional)"
              rows={2}
              disabled={pending}
              aria-invalid={fieldErrors.description?.length ? true : undefined}
            />
            <FieldError messages={fieldErrors.description} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="service-unit">Unit</Label>
              <Select
                value={values.unit}
                onValueChange={(value) => update("unit", value)}
                disabled={pending}
              >
                <SelectTrigger
                  id="service-unit"
                  className="w-full"
                  aria-invalid={fieldErrors.unit?.length ? true : undefined}
                >
                  <SelectValue placeholder="Choose a unit" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {unitOptions.map((unit) => (
                    <SelectItem key={unit} value={unit}>
                      {unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError messages={fieldErrors.unit} />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="service-price">Default price</Label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                  {currencySymbol}
                </span>
                <Input
                  id="service-price"
                  value={values.defaultUnitPrice}
                  onChange={(event) => update("defaultUnitPrice", event.target.value)}
                  inputMode="decimal"
                  placeholder="0.00"
                  className="pl-7 text-right tabular-nums"
                  disabled={pending}
                  aria-invalid={fieldErrors.price?.length ? true : undefined}
                  aria-describedby={fieldErrors.price?.length ? "service-price-error" : undefined}
                />
              </div>
              <FieldError id="service-price-error" messages={fieldErrors.price} />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="service-tax">Default tax rate</Label>
              <div className="relative">
                <Input
                  id="service-tax"
                  value={values.defaultTaxRate}
                  onChange={(event) => update("defaultTaxRate", event.target.value)}
                  inputMode="decimal"
                  className="pr-7 text-right tabular-nums"
                  disabled={pending}
                  aria-invalid={fieldErrors.tax?.length ? true : undefined}
                  aria-describedby={fieldErrors.tax?.length ? "service-tax-error" : undefined}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                  %
                </span>
              </div>
              <FieldError id="service-tax-error" messages={fieldErrors.tax} />
            </div>
          </div>

          <p className="text-xs leading-5 text-muted-foreground">
            Adding this service to an invoice copies its name, price, and tax rate into the invoice
            line. Later changes here never alter existing invoices.
          </p>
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
            <Link href="/services">Cancel</Link>
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending ? "Saving…" : mode === "new" ? "Create service" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
