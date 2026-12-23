import { describe, expect, it } from "vitest";
import {
  balanceCents,
  calculateInvoice,
  calculateLine,
  derivePaymentStatus,
  roundHalfUp,
} from "./calculations";

describe("roundHalfUp", () => {
  it("rounds exact halves up", () => {
    expect(roundHalfUp(500n, 1000n)).toBe(1n);
    expect(roundHalfUp(499n, 1000n)).toBe(0n);
    expect(roundHalfUp(1500n, 1000n)).toBe(2n);
  });
});

describe("calculateLine", () => {
  it("calculates a taxable line and rounds tax half up", () => {
    const line = calculateLine({ quantityMilli: 6000, unitPriceCents: 12000, taxRateBps: 825 });
    expect(line.lineSubtotalCents).toBe(72000);
    expect(line.taxCents).toBe(5940);
    expect(line.lineTotalCents).toBe(77940);
  });

  it("supports fractional quantities", () => {
    const line = calculateLine({ quantityMilli: 1335, unitPriceCents: 3333, taxRateBps: 825 });
    expect(line.lineSubtotalCents).toBe(4450);
    expect(line.taxCents).toBe(367);
    expect(line.lineTotalCents).toBe(4817);
  });

  it("rounds a half-cent tax upward", () => {
    const line = calculateLine({ quantityMilli: 1000, unitPriceCents: 5, taxRateBps: 1000 });
    expect(line.lineSubtotalCents).toBe(5);
    expect(line.taxCents).toBe(1);
  });

  it("rejects zero quantity and negative values", () => {
    expect(() => calculateLine({ quantityMilli: 0, unitPriceCents: 100, taxRateBps: 0 })).toThrow();
    expect(() => calculateLine({ quantityMilli: 1000, unitPriceCents: -1, taxRateBps: 0 })).toThrow();
    expect(() => calculateLine({ quantityMilli: 1000, unitPriceCents: 100, taxRateBps: 10001 })).toThrow();
  });
});

describe("calculateInvoice", () => {
  it("sums subtotals, tax and mixed-rate breakdown", () => {
    const totals = calculateInvoice([
      { quantityMilli: 1000, unitPriceCents: 85000, taxRateBps: 0 },
      { quantityMilli: 6000, unitPriceCents: 12000, taxRateBps: 825 },
      { quantityMilli: 2000, unitPriceCents: 9000, taxRateBps: 825 },
    ]);
    expect(totals.subtotalCents).toBe(175000);
    expect(totals.taxCents).toBe(7425);
    expect(totals.totalCents).toBe(182425);
    expect(totals.taxBreakdown).toEqual([
      { taxRateBps: 825, taxableCents: 90000, taxCents: 7425 },
      { taxRateBps: 0, taxableCents: 85000, taxCents: 0 },
    ]);
  });

  it("handles an empty invoice", () => {
    const totals = calculateInvoice([]);
    expect(totals).toMatchObject({ subtotalCents: 0, taxCents: 0, totalCents: 0, taxBreakdown: [] });
  });
});

describe("payment status", () => {
  it("derives unpaid, partial, and paid", () => {
    expect(derivePaymentStatus(182425, 0)).toBe("unpaid");
    expect(derivePaymentStatus(182425, 50000)).toBe("partial");
    expect(derivePaymentStatus(182425, 182425)).toBe("paid");
    expect(derivePaymentStatus(1000, 1200)).toBe("paid");
    expect(balanceCents(182425, 50000)).toBe(132425);
  });
});
