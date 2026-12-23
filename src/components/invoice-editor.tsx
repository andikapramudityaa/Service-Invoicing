"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ChevronDown,
  Clock,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  calculateInvoice,
  calculateLine,
  type CalculationLineInput,
  type CalculatedLine,
} from "@/lib/calculations";
import {
  bpsToPercentInput,
  centsToInput,
  formatMoney,
  formatTaxRate,
  isValidDateOnly,
  parseMoneyToCents,
  parseQuantityToMilli,
  parseTaxRateToBps,
} from "@/lib/format";
import type { InvoiceDraftInput } from "@/lib/types";
import { finalizeInvoiceAction, saveDraftAction } from "@/lib/actions/invoices";
import { DeleteDraftButton } from "@/components/invoice-actions";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface EditorInitialLine {
  serviceId: number | null;
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
}

export interface InvoiceEditorProps {
  invoiceId: number | null;
  initial: {
    customerId: number | null;
    issueDate: string;
    dueDate: string;
    notes: string;
    lines: EditorInitialLine[];
  };
  customers: { id: number; name: string; contactName: string; email: string; archived: boolean }[];
  services: {
    id: number;
    name: string;
    description: string;
    unit: string;
    defaultUnitPriceCents: number;
    defaultTaxRateBps: number;
  }[];
  currency: string;
  defaultTaxRateBps: number;
  paymentTermsDays: number;
}

interface EditorLine extends EditorInitialLine {
  key: string;
}

let lineKeySeed = 0;
function nextLineKey(): string {
  lineKeySeed += 1;
  return `line-${lineKeySeed}`;
}

function makeEmptyLine(defaultTaxRateBps: number): EditorLine {
  return {
    key: nextLineKey(),
    serviceId: null,
    description: "",
    quantity: "1",
    unitPrice: "",
    taxRate: bpsToPercentInput(defaultTaxRateBps),
  };
}

function lineToCalculation(line: EditorLine): CalculationLineInput | null {
  const quantityMilli = parseQuantityToMilli(line.quantity);
  if (quantityMilli === null || quantityMilli <= 0) return null;
  const unitPriceCents = line.unitPrice.trim() === "" ? 0 : parseMoneyToCents(line.unitPrice);
  if (unitPriceCents === null) return null;
  const taxRateBps = line.taxRate.trim() === "" ? 0 : parseTaxRateToBps(line.taxRate);
  if (taxRateBps === null) return null;
  return { quantityMilli, unitPriceCents, taxRateBps };
}

function isValidTaxInput(raw: string): boolean {
  return raw.trim() === "" || parseTaxRateToBps(raw) !== null;
}

function formatLineAmount(line: EditorLine, currency: string, calculated: CalculatedLine | null): string {
  if (!calculated) return "—";
  return formatMoney(calculated.lineSubtotalCents, currency);
}

export function InvoiceEditor({
  invoiceId: initialInvoiceId,
  initial,
  customers,
  services,
  currency,
  defaultTaxRateBps,
  paymentTermsDays,
}: InvoiceEditorProps) {
  const router = useRouter();
  const [invoiceId, setInvoiceId] = React.useState<number | null>(initialInvoiceId);
  const [customerId, setCustomerId] = React.useState<number | null>(
    initial.customerId ?? (customers.length === 1 ? customers[0].id : null),
  );
  const [issueDate, setIssueDate] = React.useState(initial.issueDate);
  const [dueDate, setDueDate] = React.useState(initial.dueDate);
  const [notes, setNotes] = React.useState(initial.notes);
  const [lines, setLines] = React.useState<EditorLine[]>(() =>
    initial.lines.length > 0
      ? initial.lines.map((line) => ({ ...line, key: nextLineKey() }))
      : [makeEmptyLine(defaultTaxRateBps)],
  );
  const [submitted, setSubmitted] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [activeAction, setActiveAction] = React.useState<"save" | "finalize" | null>(null);
  const [pending, startTransition] = React.useTransition();

  const selectedCustomer = customers.find((customer) => customer.id === customerId) ?? null;
  const termsLabel = paymentTermsDays === 0 ? "Due on receipt" : `Net ${paymentTermsDays}`;

  const calculations = React.useMemo(() => {
    const lineResults = lines.map((line) => {
      const calc = lineToCalculation(line);
      return calc ? calculateLine(calc) : null;
    });
    const valid = lineToCalculationEach(lines);
    return { lineResults, totals: calculateInvoice(valid) };
  }, [lines]);

  function updateLine(key: string, patch: Partial<EditorLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function addLine() {
    setLines((current) => [...current, makeEmptyLine(defaultTaxRateBps)]);
  }

  function addService(serviceId: number) {
    const service = services.find((item) => item.id === serviceId);
    if (!service) return;
    const newLine: EditorLine = {
      key: nextLineKey(),
      serviceId: service.id,
      description: service.name,
      quantity: "1",
      unitPrice: centsToInput(service.defaultUnitPriceCents),
      taxRate: bpsToPercentInput(service.defaultTaxRateBps),
    };
    setLines((current) => {
      if (
        current.length === 1 &&
        !current[0].description.trim() &&
        !current[0].unitPrice.trim()
      ) {
        return [newLine];
      }
      return [...current, newLine];
    });
  }

  function removeLine(key: string) {
    setLines((current) => {
      if (current.length > 1) return current.filter((line) => line.key !== key);
      const only = current[0];
      const blank = makeEmptyLine(defaultTaxRateBps);
      return only ? [{ ...blank, key: only.key }] : current;
    });
  }

  function buildDraftPayload(): { draft: InvoiceDraftInput | null; errors: string[] } {
    const nextErrors: string[] = [];

    if (!customerId) nextErrors.push("Choose a customer.");
    if (!isValidDateOnly(issueDate)) nextErrors.push("Enter a valid issue date.");
    if (!isValidDateOnly(dueDate)) {
      nextErrors.push("Enter a valid due date.");
    } else if (isValidDateOnly(issueDate) && dueDate < issueDate) {
      nextErrors.push("Due date cannot be before the issue date.");
    }
    if (lines.length === 0) nextErrors.push("Add at least one line item.");

    const payloadLines: InvoiceDraftInput["lines"] = [];
    lines.forEach((line, index) => {
      const number = index + 1;
      const description = line.description.trim();
      const quantityMilli = parseQuantityToMilli(line.quantity);
      const unitPriceCents = parseMoneyToCents(line.unitPrice);
      const taxRateBps = line.taxRate.trim() === "" ? 0 : parseTaxRateToBps(line.taxRate);

      if (!description) nextErrors.push(`Line ${number}: add a description.`);
      if (quantityMilli === null || quantityMilli <= 0) {
        nextErrors.push(`Line ${number}: enter a quantity greater than zero.`);
      }
      if (unitPriceCents === null) {
        nextErrors.push(`Line ${number}: enter a valid unit price, for example 120.00.`);
      }
      if (taxRateBps === null) {
        nextErrors.push(`Line ${number}: enter a tax rate between 0 and 100.`);
      }

      if (
        description &&
        quantityMilli !== null &&
        quantityMilli > 0 &&
        unitPriceCents !== null &&
        taxRateBps !== null
      ) {
        payloadLines.push({
          serviceId: line.serviceId,
          description,
          quantityMilli,
          unitPriceCents,
          taxRateBps,
        });
      }
    });

    if (nextErrors.length > 0 || customerId === null) {
      return { draft: null, errors: nextErrors };
    }

    return {
      draft: {
        customerId,
        issueDate,
        dueDate,
        notes: notes.trim(),
        lines: payloadLines,
      },
      errors: [],
    };
  }

  function runAction(action: "save" | "finalize") {
    setSubmitted(true);
    const { draft, errors: validationErrors } = buildDraftPayload();
    if (!draft || validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors([]);
    setActiveAction(action);
    startTransition(async () => {
      try {
        if (action === "finalize") {
          const result = await finalizeInvoiceAction({ id: invoiceId, draft });
          if (!result.ok || !result.data) {
            setErrors([result.ok ? "Invoice was finalized but the response was incomplete. Refresh the page." : result.error]);
            return;
          }
          router.push(`/invoices/${result.data.id}`);
          router.refresh();
          toast.success(result.message ?? "Invoice finalized.");
        } else {
          const result = await saveDraftAction({ id: invoiceId, draft });
          if (!result.ok || !result.data) {
            setErrors([result.ok ? "Draft was saved but the response was incomplete. Refresh the page." : result.error]);
            return;
          }
          if (invoiceId === null) {
            setInvoiceId(result.data.id);
            router.replace(`/invoices/${result.data.id}/edit`);
          }
          router.refresh();
          toast.success(result.message ?? "Draft saved.");
        }
      } catch {
        setErrors(["Something went wrong while saving. Please try again."]);
      } finally {
        setActiveAction(null);
      }
    });
  }

  const busy = pending || activeAction !== null;
  const noCustomers = customers.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={invoiceId ? "Edit draft" : "New invoice"}
        titleAccessory={<StatusBadge tone="outline">Draft</StatusBadge>}
        description="No invoice number yet — assigned when you finalize."
        actions={
          <>
            {invoiceId ? <DeleteDraftButton invoiceId={invoiceId} /> : null}
            <Button
              variant="secondary"
              onClick={() => runAction("save")}
              disabled={busy || noCustomers}
            >
              {activeAction === "save" ? <Loader2 className="size-4 animate-spin" /> : null}
              {activeAction === "save" ? "Saving…" : "Save draft"}
            </Button>
            <Button onClick={() => runAction("finalize")} disabled={busy || noCustomers}>
              {activeAction === "finalize" ? <Loader2 className="size-4 animate-spin" /> : null}
              {activeAction === "finalize" ? "Finalizing…" : "Finalize invoice"}
            </Button>
          </>
        }
      />

      {noCustomers ? (
        <div className="motion-notice flex flex-col gap-3 rounded-xl border border-status-warning-border bg-status-warning-bg px-4 py-3.5 text-sm text-status-warning-fg sm:flex-row sm:items-center sm:justify-between">
          <div>
            You need an active customer before you can create an invoice.
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/customers/new">Add a customer</Link>
          </Button>
        </div>
      ) : null}

      {errors.length > 0 ? (
        <div
          role="alert"
          className="motion-notice flex gap-2.5 rounded-xl border border-status-danger-border bg-status-danger-bg px-4 py-3 text-sm text-status-danger-fg"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">Please fix the following before continuing:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-5">
              {errors.map((message, index) => (
                <li key={`${message}-${index}`}>{message}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 min-[1360px]:grid-cols-[minmax(0,1fr)_320px] min-[1360px]:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invoice-customer">Customer</Label>
              <Select
                value={customerId === null ? "" : String(customerId)}
                onValueChange={(value) => setCustomerId(Number(value))}
                disabled={busy || noCustomers}
              >
                <SelectTrigger
                  id="invoice-customer"
                  className="w-full"
                  aria-invalid={submitted && !customerId ? true : undefined}
                >
                  <SelectValue placeholder="Select a customer" />
                </SelectTrigger>
                <SelectContent position="popper" className="w-[var(--radix-select-trigger-width)]">
                  {customers.map((customer) => (
                    <SelectItem key={customer.id} value={String(customer.id)}>
                      {customer.name}
                      {customer.archived ? " (archived)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {selectedCustomer
                  ? [selectedCustomer.contactName, selectedCustomer.email].filter(Boolean).join(" · ") ||
                    "No contact details on file."
                  : "Choose who this invoice is for."}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="issue-date">Issue date</Label>
                <Input
                  id="issue-date"
                  type="date"
                  value={issueDate}
                  onChange={(event) => setIssueDate(event.target.value)}
                  disabled={busy}
                  aria-invalid={submitted && !isValidDateOnly(issueDate) ? true : undefined}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="due-date">Due date</Label>
                <Input
                  id="due-date"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  disabled={busy}
                  aria-invalid={
                    submitted && (!isValidDateOnly(dueDate) || (isValidDateOnly(issueDate) && dueDate < issueDate))
                      ? true
                      : undefined
                  }
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Payment terms</Label>
                <div className="flex h-10 items-center rounded-[10px] border border-input bg-muted/50 px-3 text-sm text-muted-foreground">
                  {termsLabel}
                </div>
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-[-0.01em] text-foreground">Line items</h2>
              <span className="text-xs text-muted-foreground">
                {lines.length} item{lines.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_64px_104px_96px_96px_36px] md:gap-2 md:px-0.5">
              <div className="text-xs font-medium text-muted-foreground">Description</div>
              <div className="text-right text-xs font-medium text-muted-foreground">Qty</div>
              <div className="text-right text-xs font-medium text-muted-foreground">Unit price</div>
              <div className="text-xs font-medium text-muted-foreground">Tax</div>
              <div className="text-right text-xs font-medium text-muted-foreground">Amount</div>
              <div />
            </div>

            <div className="flex flex-col gap-3 md:gap-2">
              {lines.map((line, index) => {
                const calculated = calculations.lineResults[index];
                const descriptionInvalid = submitted && !line.description.trim();
                const quantityInvalid =
                  submitted &&
                  (parseQuantityToMilli(line.quantity) === null ||
                    (parseQuantityToMilli(line.quantity) ?? 0) <= 0);
                const priceInvalid = submitted && parseMoneyToCents(line.unitPrice) === null;
                const taxInvalid = submitted && !isValidTaxInput(line.taxRate);
                return (
                  <div
                    key={line.key}
                    className="motion-item rounded-xl border border-border p-3 md:rounded-none md:border-0 md:p-0"
                  >
                    <div className="flex flex-col gap-2 md:hidden">
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-xs">Description</Label>
                        <Input
                          value={line.description}
                          onChange={(event) =>
                            updateLine(line.key, { description: event.target.value })
                          }
                          placeholder="Describe the service or item"
                          aria-label={`Line ${index + 1} description`}
                          aria-invalid={descriptionInvalid || undefined}
                          disabled={busy}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="flex flex-col gap-1.5">
                          <Label className="text-xs">Qty</Label>
                          <Input
                            value={line.quantity}
                            onChange={(event) =>
                              updateLine(line.key, { quantity: event.target.value })
                            }
                            inputMode="decimal"
                            aria-label={`Line ${index + 1} quantity`}
                            aria-invalid={quantityInvalid || undefined}
                            className="text-right tabular-nums"
                            disabled={busy}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Label className="text-xs">Unit price</Label>
                          <Input
                            value={line.unitPrice}
                            onChange={(event) =>
                              updateLine(line.key, { unitPrice: event.target.value })
                            }
                            inputMode="decimal"
                            placeholder="0.00"
                            aria-label={`Line ${index + 1} unit price`}
                            aria-invalid={priceInvalid || undefined}
                            className="text-right tabular-nums"
                            disabled={busy}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Label className="text-xs">Tax</Label>
                          <div className="relative">
                            <Input
                              value={line.taxRate}
                              onChange={(event) =>
                                updateLine(line.key, { taxRate: event.target.value })
                              }
                              inputMode="decimal"
                              aria-label={`Line ${index + 1} tax rate`}
                              aria-invalid={taxInvalid || undefined}
                              className="pr-7 text-right tabular-nums"
                              disabled={busy}
                            />
                            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                              %
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="text-xs text-muted-foreground">
                          Amount{" "}
                          <span className="ml-1 text-sm font-medium text-foreground tabular-nums">
                            {formatLineAmount(line, currency, calculated)}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => removeLine(line.key)}
                          disabled={busy}
                          aria-label={
                            lines.length === 1 ? `Clear line ${index + 1}` : `Remove line ${index + 1}`
                          }
                          title={lines.length === 1 ? "Clear line" : "Remove line"}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>

                    <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_64px_104px_96px_96px_36px] md:items-start md:gap-2">
                      <Input
                        value={line.description}
                        onChange={(event) =>
                          updateLine(line.key, { description: event.target.value })
                        }
                        placeholder="Describe the service or item"
                        aria-label={`Line ${index + 1} description`}
                        aria-invalid={descriptionInvalid || undefined}
                        disabled={busy}
                      />
                      <Input
                        value={line.quantity}
                        onChange={(event) =>
                          updateLine(line.key, { quantity: event.target.value })
                        }
                        inputMode="decimal"
                        aria-label={`Line ${index + 1} quantity`}
                        aria-invalid={quantityInvalid || undefined}
                        className="text-right tabular-nums"
                        disabled={busy}
                      />
                      <Input
                        value={line.unitPrice}
                        onChange={(event) =>
                          updateLine(line.key, { unitPrice: event.target.value })
                        }
                        inputMode="decimal"
                        placeholder="0.00"
                        aria-label={`Line ${index + 1} unit price`}
                        aria-invalid={priceInvalid || undefined}
                        className="text-right tabular-nums"
                        disabled={busy}
                      />
                      <div className="relative">
                        <Input
                          value={line.taxRate}
                          onChange={(event) =>
                            updateLine(line.key, { taxRate: event.target.value })
                          }
                          inputMode="decimal"
                          aria-label={`Line ${index + 1} tax rate`}
                          aria-invalid={taxInvalid || undefined}
                          className="pr-7 text-right tabular-nums"
                          disabled={busy}
                        />
                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                          %
                        </span>
                      </div>
                      <div className="flex h-10 items-center justify-end text-sm font-medium whitespace-nowrap text-foreground tabular-nums">
                        {formatLineAmount(line, currency, calculated)}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeLine(line.key)}
                        disabled={busy}
                        aria-label={
                          lines.length === 1 ? `Clear line ${index + 1}` : `Remove line ${index + 1}`
                        }
                        title={lines.length === 1 ? "Clear line" : "Remove line"}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={addLine} disabled={busy}>
                <Plus />
                Add line
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" disabled={busy || services.length === 0}>
                    Add service
                    <ChevronDown className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-72">
                  <DropdownMenuLabel>Service catalog</DropdownMenuLabel>
                  {services.length === 0 ? (
                    <div className="px-1.5 py-2 text-xs text-muted-foreground">
                      No active services yet. Add one under Services.
                    </div>
                  ) : (
                    services.map((service) => (
                      <DropdownMenuItem
                        key={service.id}
                        onSelect={() => addService(service.id)}
                        className="flex-col items-start gap-0.5"
                      >
                        <span className="font-medium text-foreground">{service.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatMoney(service.defaultUnitPriceCents, currency)} · {formatTaxRate(service.defaultTaxRateBps)} tax
                        </span>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </section>

          <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5">
            <Label htmlFor="invoice-notes">Notes & payment terms</Label>
            <Textarea
              id="invoice-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Payment terms, bank details, or a thank-you note."
              disabled={busy}
              className="min-h-24"
            />
          </section>
        </div>

        <aside className="flex flex-col gap-4 min-[1360px]:sticky min-[1360px]:top-24">
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
            <h2 className="text-lg font-semibold tracking-[-0.01em] text-foreground">Summary</h2>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium tabular-nums">
                {formatMoney(calculations.totals.subtotalCents, currency)}
              </span>
            </div>
            {calculations.totals.taxBreakdown.length > 0 ? (
              calculations.totals.taxBreakdown.map((row) => (
                <div key={row.taxRateBps} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Tax · {formatTaxRate(row.taxRateBps)}</span>
                  <span className="font-medium tabular-nums">
                    {formatMoney(row.taxCents, currency)}
                  </span>
                </div>
              ))
            ) : (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Tax</span>
                <span className="font-medium tabular-nums">{formatMoney(0, currency)}</span>
              </div>
            )}
            <div className="border-t border-border pt-3">
              <div className="flex items-center justify-between">
                <span className="text-lg font-semibold">Total</span>
                <span
                  key={calculations.totals.totalCents}
                  className="motion-number inline-block text-xl font-semibold tracking-[-0.02em] tabular-nums"
                >
                  {formatMoney(calculations.totals.totalCents, currency)}
                </span>
              </div>
            </div>
            <p className="text-xs leading-4 text-muted-foreground">
              Tax is calculated per line and rounded to the cent.
            </p>
          </section>

          <div className="flex items-start gap-2.5 rounded-[10px] bg-muted px-3.5 py-3 text-xs leading-4 text-muted-foreground">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>This is a draft. Line items and dates stay editable until you finalize it.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}

function lineToCalculationEach(lines: EditorLine[]): CalculationLineInput[] {
  const result: CalculationLineInput[] = [];
  for (const line of lines) {
    const calc = lineToCalculation(line);
    if (calc) result.push(calc);
  }
  return result;
}
