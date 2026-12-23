export interface CalculationLineInput {
  quantityMilli: number;
  unitPriceCents: number;
  taxRateBps: number;
}

export interface CalculatedLine extends CalculationLineInput {
  lineSubtotalCents: number;
  taxCents: number;
  lineTotalCents: number;
}

export interface TaxBreakdownRow {
  taxRateBps: number;
  taxableCents: number;
  taxCents: number;
}

export interface InvoiceTotals {
  lines: CalculatedLine[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  taxBreakdown: TaxBreakdownRow[];
}

export type PaymentStatus = "unpaid" | "partial" | "paid";

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

function assertSafeInteger(value: number, label: string, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(`${label} must be an integer between ${min} and ${max}.`);
  }
}

/**
 * Rounds positive rational values to the nearest integer, with halves rounded up.
 * All monetary calculations use this so the UI, server, and PDF agree exactly.
 */
export function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (numerator < 0n) throw new RangeError("Negative values are not supported.");
  if (denominator <= 0n) throw new RangeError("Denominator must be positive.");
  return (numerator * 2n + denominator) / (denominator * 2n);
}

function toSafeNumber(value: bigint, label: string): number {
  if (value > MAX_SAFE) throw new RangeError(`${label} is too large to calculate safely.`);
  return Number(value);
}

export function calculateLine(input: CalculationLineInput): CalculatedLine {
  assertSafeInteger(input.quantityMilli, "Quantity", 1);
  assertSafeInteger(input.unitPriceCents, "Unit price", 0);
  assertSafeInteger(input.taxRateBps, "Tax rate", 0, 10000);

  const subtotal = roundHalfUp(
    BigInt(input.quantityMilli) * BigInt(input.unitPriceCents),
    1000n,
  );
  const tax = roundHalfUp(subtotal * BigInt(input.taxRateBps), 10000n);
  return {
    ...input,
    lineSubtotalCents: toSafeNumber(subtotal, "Line subtotal"),
    taxCents: toSafeNumber(tax, "Line tax"),
    lineTotalCents: toSafeNumber(subtotal + tax, "Line total"),
  };
}

export function calculateInvoice(lines: CalculationLineInput[]): InvoiceTotals {
  const calculated = lines.map(calculateLine);
  let subtotal = 0n;
  let tax = 0n;
  const breakdown = new Map<number, { taxableCents: bigint; taxCents: bigint }>();

  for (const line of calculated) {
    subtotal += BigInt(line.lineSubtotalCents);
    tax += BigInt(line.taxCents);
    const existing = breakdown.get(line.taxRateBps) ?? { taxableCents: 0n, taxCents: 0n };
    existing.taxableCents += BigInt(line.lineSubtotalCents);
    existing.taxCents += BigInt(line.taxCents);
    breakdown.set(line.taxRateBps, existing);
  }

  const taxBreakdown: TaxBreakdownRow[] = [...breakdown.entries()]
    .sort(([a], [b]) => b - a)
    .map(([taxRateBps, row]) => ({
      taxRateBps,
      taxableCents: toSafeNumber(row.taxableCents, "Taxable subtotal"),
      taxCents: toSafeNumber(row.taxCents, "Tax subtotal"),
    }));

  return {
    lines: calculated,
    subtotalCents: toSafeNumber(subtotal, "Subtotal"),
    taxCents: toSafeNumber(tax, "Tax"),
    totalCents: toSafeNumber(subtotal + tax, "Invoice total"),
    taxBreakdown,
  };
}

export function sumPayments(payments: { amountCents: number }[]): number {
  let total = 0n;
  for (const payment of payments) {
    assertSafeInteger(payment.amountCents, "Payment amount", 0);
    total += BigInt(payment.amountCents);
  }
  return toSafeNumber(total, "Payments total");
}

export function balanceCents(totalCents: number, paidCents: number): number {
  assertSafeInteger(totalCents, "Invoice total", 0);
  assertSafeInteger(paidCents, "Paid total", 0);
  return totalCents - paidCents;
}

export function derivePaymentStatus(totalCents: number, paidCents: number): PaymentStatus {
  const balance = balanceCents(totalCents, paidCents);
  if (balance <= 0) return "paid";
  if (paidCents > 0) return "partial";
  return "unpaid";
}
