import { describe, expect, it } from "vitest";
import {
  addDaysISO,
  centsToInput,
  formatMoney,
  formatMonthLabel,
  formatQuantity,
  formatTaxRate,
  isValidDateOnly,
  isValidMonth,
  milliToQuantityInput,
  parseMoneyToCents,
  parseQuantityToMilli,
  parseTaxRateToBps,
  shiftMonth,
} from "./format";

describe("money parsing and formatting", () => {
  it("parses dollars into cents without floating point drift", () => {
    expect(parseMoneyToCents("120")).toBe(12000);
    expect(parseMoneyToCents("1,824.25")).toBe(182425);
    expect(parseMoneyToCents("$0.50")).toBe(50);
    expect(parseMoneyToCents("0.10")).toBe(10);
    expect(parseMoneyToCents("1.005")).toBeNull();
    expect(parseMoneyToCents("-5")).toBeNull();
    expect(parseMoneyToCents("abc")).toBeNull();
  });

  it("formats input values and money", () => {
    expect(centsToInput(85000)).toBe("850.00");
    expect(centsToInput(5)).toBe("0.05");
    expect(formatMoney(182425, "USD")).toBe("$1,824.25");
  });
});

describe("quantity parsing", () => {
  it("supports up to three decimals", () => {
    expect(parseQuantityToMilli("2.5")).toBe(2500);
    expect(parseQuantityToMilli("1.335")).toBe(1335);
    expect(parseQuantityToMilli("0.001")).toBe(1);
    expect(parseQuantityToMilli("1.2345")).toBeNull();
    expect(parseQuantityToMilli("-1")).toBeNull();
  });

  it("formats trailing zeros away", () => {
    expect(milliToQuantityInput(1000)).toBe("1");
    expect(milliToQuantityInput(1500)).toBe("1.5");
    expect(formatQuantity(1335)).toBe("1.335");
  });
});

describe("tax rate parsing", () => {
  it("supports two decimals and strips percent", () => {
    expect(parseTaxRateToBps("8.25")).toBe(825);
    expect(parseTaxRateToBps("8.25%")).toBe(825);
    expect(parseTaxRateToBps("0")).toBe(0);
    expect(parseTaxRateToBps("100")).toBe(10000);
    expect(parseTaxRateToBps("100.01")).toBeNull();
    expect(parseTaxRateToBps("8.255")).toBeNull();
  });

  it("formats rates concisely", () => {
    expect(formatTaxRate(825)).toBe("8.25%");
    expect(formatTaxRate(800)).toBe("8%");
    expect(formatTaxRate(0)).toBe("0%");
  });
});

describe("date helpers", () => {
  it("validates real calendar dates", () => {
    expect(isValidDateOnly("2026-12-22")).toBe(true);
    expect(isValidDateOnly("2026-02-30")).toBe(false);
    expect(isValidDateOnly("22-12-2026")).toBe(false);
  });

  it("adds days across month and year boundaries", () => {
    expect(addDaysISO("2026-12-30", 5)).toBe("2027-01-04");
    expect(addDaysISO("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("validates, labels and shifts months", () => {
    expect(isValidMonth("2026-12")).toBe(true);
    expect(isValidMonth("2026-13")).toBe(false);
    expect(isValidMonth("2026-1")).toBe(false);
    expect(formatMonthLabel("2026-12")).toBe("December 2026");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
});
