"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { updateSettingsAction } from "@/lib/actions/settings";
import {
  formatMoney,
  parseTaxRateToBps,
} from "@/lib/format";
import type { SettingsInput } from "@/lib/types";
import {
  CURRENCIES,
  PAYMENT_TERMS_OPTIONS,
  TIMEZONES,
} from "@/lib/validation";
import { PageHeader } from "@/components/page-header";
import { FieldError, FormError } from "@/components/form-feedback";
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

export interface SettingsFormInitial {
  businessName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  taxId: string;
  currency: string;
  invoicePrefix: string;
  nextInvoiceNumber: string;
  defaultTaxRate: string;
  paymentTermsDays: number;
  paymentTermsNotes: string;
  timezone: string;
}

export function SettingsForm({ initial }: { initial: SettingsFormInitial }) {
  const router = useRouter();
  const [values, setValues] = React.useState<SettingsFormInitial>(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [pending, startTransition] = React.useTransition();

  function update<K extends keyof SettingsFormInitial>(key: K, value: SettingsFormInitial[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const taxBps = parseTaxRateToBps(values.defaultTaxRate);
    const nextNumber = Number(values.nextInvoiceNumber);
    const nextErrors: Record<string, string[]> = {};
    if (taxBps === null) nextErrors.defaultTaxRate = ["Enter a tax rate between 0 and 100."];
    if (!Number.isInteger(nextNumber) || nextNumber < 1) {
      nextErrors.nextInvoiceNumber = ["Next invoice number must be a whole number of at least 1."];
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Please check the highlighted fields.");
      return;
    }

    const payload: SettingsInput = {
      businessName: values.businessName,
      email: values.email,
      phone: values.phone,
      addressLine1: values.addressLine1,
      addressLine2: values.addressLine2,
      city: values.city,
      region: values.region,
      postalCode: values.postalCode,
      taxId: values.taxId,
      currency: values.currency,
      invoicePrefix: values.invoicePrefix,
      nextInvoiceNumber: nextNumber,
      defaultTaxRateBps: taxBps as number,
      paymentTermsDays: values.paymentTermsDays,
      paymentTermsNotes: values.paymentTermsNotes,
      timezone: values.timezone,
    };

    startTransition(async () => {
      try {
        const result = await updateSettingsAction(payload);
        if (!result.ok) {
          const mapped: Record<string, string[]> = { ...(result.fieldErrors ?? {}) };
          if (mapped.defaultTaxRateBps) {
            mapped.defaultTaxRate = mapped.defaultTaxRateBps;
            delete mapped.defaultTaxRateBps;
          }
          setError(result.error);
          setFieldErrors(mapped);
          return;
        }
        toast.success(result.message ?? "Settings saved.");
        router.refresh();
      } catch {
        setError("Could not save settings. Please try again.");
      }
    });
  }

  const previewTaxBps = parseTaxRateToBps(values.defaultTaxRate) ?? 0;
  const sampleSubtotal = 100_000;
  const sampleTax = Math.round((sampleSubtotal * previewTaxBps) / 10000);
  const previewNumber = `${values.invoicePrefix || "INV-"}${String(
    Number.isInteger(Number(values.nextInvoiceNumber)) && Number(values.nextInvoiceNumber) > 0
      ? Number(values.nextInvoiceNumber)
      : 1,
  ).padStart(4, "0")}`;
  const addressLine = [
    values.addressLine1,
    values.addressLine2,
    [values.city, values.region, values.postalCode].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
  const termsLabel =
    PAYMENT_TERMS_OPTIONS.find((option) => option.days === values.paymentTermsDays)?.days === 0
      ? "Due on receipt"
      : `Net ${values.paymentTermsDays}`;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        description="Business details, invoice defaults, and the information printed on PDFs."
        actions={
          <Button type="submit" form="settings-form" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {pending ? "Saving…" : "Save changes"}
          </Button>
        }
      />

      <FormError error={error} />

      <form
        id="settings-form"
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start"
      >
        <div className="flex min-w-0 flex-col gap-5">
          <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 sm:p-6">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.01em] text-foreground">
                Business details
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                This information appears on every invoice PDF.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="settings-business-name">Business name</Label>
                <Input
                  id="settings-business-name"
                  value={values.businessName}
                  onChange={(event) => update("businessName", event.target.value)}
                  placeholder="e.g. Northstar Studio"
                  disabled={pending}
                  aria-invalid={fieldErrors.businessName?.length ? true : undefined}
                  aria-describedby={fieldErrors.businessName?.length ? "settings-business-name-error" : undefined}
                />
                <FieldError id="settings-business-name-error" messages={fieldErrors.businessName} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="settings-email">Email</Label>
                <Input
                  id="settings-email"
                  type="email"
                  value={values.email}
                  onChange={(event) => update("email", event.target.value)}
                  placeholder="billing@northstar.studio"
                  disabled={pending}
                  aria-invalid={fieldErrors.email?.length ? true : undefined}
                />
                <FieldError messages={fieldErrors.email} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="settings-phone">Phone</Label>
                <Input
                  id="settings-phone"
                  type="tel"
                  value={values.phone}
                  onChange={(event) => update("phone", event.target.value)}
                  placeholder="(555) 000-0000"
                  disabled={pending}
                  aria-invalid={fieldErrors.phone?.length ? true : undefined}
                />
                <FieldError messages={fieldErrors.phone} />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="settings-address1">Address line 1</Label>
                <Input
                  id="settings-address1"
                  value={values.addressLine1}
                  onChange={(event) => update("addressLine1", event.target.value)}
                  placeholder="Street address"
                  disabled={pending}
                  aria-invalid={fieldErrors.addressLine1?.length ? true : undefined}
                />
                <FieldError messages={fieldErrors.addressLine1} />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="settings-address2">Address line 2</Label>
                <Input
                  id="settings-address2"
                  value={values.addressLine2}
                  onChange={(event) => update("addressLine2", event.target.value)}
                  placeholder="Suite, unit, or building (optional)"
                  disabled={pending}
                  aria-invalid={fieldErrors.addressLine2?.length ? true : undefined}
                />
                <FieldError messages={fieldErrors.addressLine2} />
              </div>

              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="settings-city">City</Label>
                  <Input
                    id="settings-city"
                    value={values.city}
                    onChange={(event) => update("city", event.target.value)}
                    disabled={pending}
                    aria-invalid={fieldErrors.city?.length ? true : undefined}
                  />
                  <FieldError messages={fieldErrors.city} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="settings-region">State / region</Label>
                  <Input
                    id="settings-region"
                    value={values.region}
                    onChange={(event) => update("region", event.target.value)}
                    disabled={pending}
                    aria-invalid={fieldErrors.region?.length ? true : undefined}
                  />
                  <FieldError messages={fieldErrors.region} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="settings-postal">Postal code</Label>
                  <Input
                    id="settings-postal"
                    value={values.postalCode}
                    onChange={(event) => update("postalCode", event.target.value)}
                    disabled={pending}
                    aria-invalid={fieldErrors.postalCode?.length ? true : undefined}
                  />
                  <FieldError messages={fieldErrors.postalCode} />
                </div>
              </div>

              <div className="flex flex-col gap-1.5 sm:max-w-[50%]">
                <Label htmlFor="settings-tax-id">Tax ID</Label>
                <Input
                  id="settings-tax-id"
                  value={values.taxId}
                  onChange={(event) => update("taxId", event.target.value)}
                  placeholder="Optional"
                  disabled={pending}
                  aria-invalid={fieldErrors.taxId?.length ? true : undefined}
                />
                <FieldError messages={fieldErrors.taxId} />
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 sm:p-6">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.01em] text-foreground">
                Invoice defaults
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Defaults for numbering, payment terms, and new draft invoices.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="settings-currency">Currency</Label>
                <Select
                  value={values.currency}
                  onValueChange={(value) => update("currency", value)}
                  disabled={pending}
                >
                  <SelectTrigger id="settings-currency" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {CURRENCIES.map((currency) => (
                      <SelectItem key={currency.code} value={currency.code}>
                        {currency.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError messages={fieldErrors.currency} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="settings-prefix">Invoice prefix</Label>
                <Input
                  id="settings-prefix"
                  value={values.invoicePrefix}
                  onChange={(event) => update("invoicePrefix", event.target.value)}
                  placeholder="INV-"
                  maxLength={12}
                  disabled={pending}
                  aria-invalid={fieldErrors.invoicePrefix?.length ? true : undefined}
                />
                <FieldError messages={fieldErrors.invoicePrefix} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="settings-next-number">Next invoice number</Label>
                <Input
                  id="settings-next-number"
                  value={values.nextInvoiceNumber}
                  onChange={(event) => update("nextInvoiceNumber", event.target.value)}
                  inputMode="numeric"
                  disabled={pending}
                  aria-invalid={fieldErrors.nextInvoiceNumber?.length ? true : undefined}
                />
                <FieldError messages={fieldErrors.nextInvoiceNumber} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="settings-tax">Default tax rate</Label>
                <div className="relative">
                  <Input
                    id="settings-tax"
                    value={values.defaultTaxRate}
                    onChange={(event) => update("defaultTaxRate", event.target.value)}
                    inputMode="decimal"
                    disabled={pending}
                    className="pr-7 text-right tabular-nums"
                    aria-invalid={fieldErrors.defaultTaxRate?.length ? true : undefined}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                    %
                  </span>
                </div>
                <FieldError messages={fieldErrors.defaultTaxRate} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="settings-terms">Payment terms</Label>
                <Select
                  value={String(values.paymentTermsDays)}
                  onValueChange={(value) => update("paymentTermsDays", Number(value))}
                  disabled={pending}
                >
                  <SelectTrigger id="settings-terms" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {PAYMENT_TERMS_OPTIONS.map((option) => (
                      <SelectItem key={option.days} value={String(option.days)}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError messages={fieldErrors.paymentTermsDays} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="settings-timezone">Timezone</Label>
                <Select
                  value={values.timezone}
                  onValueChange={(value) => update("timezone", value)}
                  disabled={pending}
                >
                  <SelectTrigger id="settings-timezone" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {TIMEZONES.map((timezone) => (
                      <SelectItem key={timezone.value} value={timezone.value}>
                        {timezone.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError messages={fieldErrors.timezone} />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="settings-notes">Default notes & payment terms</Label>
              <Textarea
                id="settings-notes"
                value={values.paymentTermsNotes}
                onChange={(event) => update("paymentTermsNotes", event.target.value)}
                placeholder="Prefilled on new invoice drafts. You can edit it on each invoice."
                rows={3}
                disabled={pending}
                className="min-h-24"
                aria-invalid={fieldErrors.paymentTermsNotes?.length ? true : undefined}
              />
              <FieldError messages={fieldErrors.paymentTermsNotes} />
            </div>

            <p className="text-xs leading-5 text-muted-foreground">
              Changing the next invoice number affects future invoices only. Finalized invoices keep
              their assigned numbers. Timezone controls when an invoice is marked overdue.
            </p>
          </section>

          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>

        <aside className="xl:sticky xl:top-24">
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
            <div>
              <h2 className="text-base font-semibold text-foreground">PDF preview</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                A quick preview of your business details and defaults.
              </p>
            </div>

            <div className="flex flex-col gap-4 rounded-lg border border-border bg-background p-4 text-[11px] leading-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-foreground">
                    {values.businessName || "Your business name"}
                  </div>
                  <div className="mt-1 text-muted-foreground">
                    {addressLine || "Your business address"}
                  </div>
                  {values.email ? <div className="text-muted-foreground">{values.email}</div> : null}
                  {values.phone ? <div className="text-muted-foreground">{values.phone}</div> : null}
                  {values.taxId ? (
                    <div className="text-muted-foreground">Tax ID: {values.taxId}</div>
                  ) : null}
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[9px] font-semibold tracking-[0.12em] text-muted-foreground">
                    INVOICE
                  </div>
                  <div className="mt-0.5 text-base font-bold tracking-[-0.02em]">{previewNumber}</div>
                </div>
              </div>

              <div className="border-t border-border" />

              <div className="flex justify-between gap-4">
                <div>
                  <div className="text-[9px] font-semibold tracking-[0.1em] text-muted-foreground">
                    BILLED TO
                  </div>
                  <div className="mt-1 text-xs font-semibold">Customer name</div>
                  <div className="mt-0.5 text-muted-foreground">Customer billing address</div>
                </div>
                <div className="shrink-0 text-right text-muted-foreground">
                  <div>Terms: {termsLabel}</div>
                  <div className="mt-0.5">Tax: {values.defaultTaxRate || "0"}%</div>
                </div>
              </div>

              <div className="border-t border-border" />

              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-foreground">Sample line item</div>
                  <div className="text-muted-foreground">1 × {formatMoney(sampleSubtotal, values.currency)}</div>
                </div>
                <div className="font-medium tabular-nums">{formatMoney(sampleSubtotal, values.currency)}</div>
              </div>

              <div className="ml-auto flex w-[190px] flex-col gap-1.5 border-t border-border pt-2">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatMoney(sampleSubtotal, values.currency)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax</span>
                  <span className="tabular-nums">{formatMoney(sampleTax, values.currency)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-1.5 text-xs font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{formatMoney(sampleSubtotal + sampleTax, values.currency)}</span>
                </div>
              </div>

              {(values.paymentTermsNotes || "").trim() ? (
                <div className="rounded-md bg-muted px-3 py-2 text-[10px] leading-4 text-muted-foreground">
                  {(values.paymentTermsNotes || "").trim().slice(0, 180)}
                  {(values.paymentTermsNotes || "").trim().length > 180 ? "…" : ""}
                </div>
              ) : null}
            </div>

            <p className="text-xs leading-4 text-muted-foreground">
              Finalized invoices keep a snapshot of the business and customer details from the time
              they were finalized, so old PDFs never change.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
