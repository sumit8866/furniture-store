import { describe, expect, it } from "vitest";
import { z } from "zod";
import { couponAmount, maybeRupees, readPieces, readSpecs, rupees, sendForm, settingsForm } from "@/lib/admin-forms";
import { parseCsv, decodeCsv, toCsv } from "@/lib/csv";
import { readForm } from "@/lib/forms";
import { chartTicks, shortRupees } from "@/lib/money";
import { link } from "@/lib/query";
import { isGstin, split, taxLine, taxYear } from "@/lib/tax";

const form = (values: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) for (const v of [value].flat()) data.append(key, v);
  return data;
};

describe("GST", () => {
  const line = { itemId: 1, name: "Sofa", sku: "A", hsn: "9401", quantity: 1, gstPercent: 18, totalPaise: 1_180_000 };
  it("takes the tax out of the price", () => {
    expect(taxLine(line, true)).toMatchObject({ taxablePaise: 1_000_000, cgstPaise: 90_000, sgstPaise: 90_000, igstPaise: 0 });
    expect(taxLine(line, false)).toMatchObject({ taxablePaise: 1_000_000, cgstPaise: 0, sgstPaise: 0, igstPaise: 180_000 });
  });
  it("always adds up to the price, for any price and rate", () => {
    for (let total = 1; total < 4000; total += 7) for (const gstPercent of [0, 5, 12, 18, 28, 40]) for (const same of [true, false]) {
      const t = taxLine({ ...line, totalPaise: total, gstPercent }, same);
      expect(t.taxablePaise + t.cgstPaise + t.sgstPaise + t.igstPaise).toBe(total);
      expect(t.cgstPaise).toBe(t.sgstPaise);
      expect(t.taxablePaise).toBeGreaterThanOrEqual(0);
    }
  });
  it("splits an amount without losing a paisa", () => {
    expect(split(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(split(0, [5, 5])).toEqual([0, 0]);
    expect(split(7, [0, 0])).toEqual([7, 0]);
    for (let amount = 0; amount < 500; amount += 13) expect(split(amount, [3, 11, 7, 0, 29]).reduce((a, b) => a + b, 0)).toBe(amount);
  });
  it("changes the tax year on 1 April, in Indian time", () => {
    expect(taxYear(new Date("2026-12-28T00:00:00Z"))).toBe("2627");
    expect(taxYear(new Date("2027-03-31T18:29:59Z"))).toBe("2627");
    expect(taxYear(new Date("2027-03-31T18:30:00Z"))).toBe("2728");
    expect(taxYear(new Date("2099-05-01T00:00:00Z"))).toBe("9900");
  });
  it("knows a real GST number from a typing mistake", () => {
    // An example number from the public documentation of the GST system.
    expect(isGstin("27AAPFU0939F1ZV")).toBe(true);
    for (const wrong of ["27AAPFU0939F1ZW", "27AAPFU0993F1ZV", "27aapfu0939f1zv", "", "27AAPFU0939F1Z"]) expect(isGstin(wrong)).toBe(false);
  });
});

describe("CSV files", () => {
  it("keeps commas, quotes, new lines and rupee signs", () => {
    const rows = [["Name", "Note"], ['Sofa, "big"', "line 1\nline 2"], ["₹ हिन्दी", "x"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it("never lets a cell run as a formula in Excel, and reads it back as it was", () => {
    const file = toCsv([["=HYPERLINK(\"http://x\")", "+91", "@a", "-5", -5]]);
    expect(file).toContain("'=HYPERLINK");
    expect(file).toContain("'+91");
    expect(parseCsv(file)).toEqual([['=HYPERLINK("http://x")', "+91", "@a", "-5", "-5"]]);
  });
  it("reads files from other programs", () => {
    expect(parseCsv("a,b\nc,d")).toEqual([["a", "b"], ["c", "d"]]);
    expect(parseCsv("a,b\r\n\r\n,,\r\nc,\r\n")).toEqual([["a", "b"], ["c", ""]]);
    expect(decodeCsv(new Uint8Array([67, 97, 102, 233]))).toBe("Café");
    expect(parseCsv("")).toEqual([]);
  });
});

describe("what staff type", () => {
  it("reads amounts the way people write them", () => {
    const read = (text: string) => rupees({ min: 1 }).safeParse(text);
    expect(read("12,499").data).toBe(1_249_900);
    expect(read("₹ 1,24,999.50").data).toBe(12_499_950);
    expect(read("0.01").success).toBe(false);
    for (const wrong of ["", "abc", "-5", "1e5", "12.345", "99999999", "12 499 x", "NaN"]) expect(read(wrong).success, wrong).toBe(false);
    expect(maybeRupees.parse("")).toBeNull();
    expect(maybeRupees.safeParse("x").success).toBe(false);
  });
  it("reads lists, tick boxes and fields with a number in the name", () => {
    const schema = z.object({ name: z.string(), tags: z.array(z.string()) });
    expect(readForm(schema, form({ name: "a", tags: ["x", "y"] }))).toEqual({ data: { name: "a", tags: ["x", "y"] } });
    expect(readForm(schema, form({ name: "a" }))).toEqual({ data: { name: "a", tags: [] } });
    expect(readPieces(form({ "item-4": "2", "item-x": "1", "item-5": "-1", "item-6": "0" }))).toEqual([{ itemId: 4, quantity: 2 }, { itemId: 6, quantity: 0 }]);
    expect(readSpecs(form({ "spec-width": " 90\n", other: "1" }))).toEqual({ width: "90" });
  });
  it("only allows safe tracking links", () => {
    const base = { number: "GG23456789", courier: "Own van", trackingNumber: "" };
    const ok = (trackingUrl: string) => "data" in readForm(sendForm, form({ ...base, trackingUrl }));
    expect(ok("")).toBe(true);
    expect(ok("https://courier.example/t?id=1")).toBe(true);
    for (const bad of ["javascript:alert(1)", "http://x.example", "https://", "data:text/html,x", 'https://x.example/"><script>']) expect(ok(bad), bad).toBe(false);
  });
  it("checks the rules of a coupon", () => {
    const base = { minOrderPaise: 1_000_000, startsOn: null, endsOn: null };
    expect(couponAmount({ ...base, kind: "percent", value: "10" })).toEqual({ value: 10 });
    expect(couponAmount({ ...base, kind: "flat", value: "500" })).toEqual({ value: 50_000 });
    expect(couponAmount({ ...base, kind: "delivery", value: "" })).toEqual({ value: 0 });
    expect(couponAmount({ ...base, kind: "percent", value: "95" })).toMatchObject({ field: "value" });
    expect(couponAmount({ ...base, kind: "flat", value: "10000" })).toMatchObject({ field: "minOrderPaise" });
    expect(couponAmount({ ...base, kind: "percent", value: "10", startsOn: "2027-01-02", endsOn: "2027-01-01" })).toMatchObject({ field: "endsOn" });
  });
  it("keeps at least one way to pay", () => {
    const base = { sellerName: "A", sellerAddress: "B", sellerState: "Gujarat", gstin: "", sellerPhone: "", sellerEmail: "", cashLimitPaise: "0", lowStock: "3", returnDays: "7" };
    expect(settingsForm.safeParse({ ...base, payOnline: "on", payCash: "" }).success).toBe(true);
    expect(settingsForm.safeParse({ ...base, payOnline: "", payCash: "" }).success).toBe(false);
  });
});

describe("numbers on charts", () => {
  it("uses lakh and crore", () => {
    expect([0, 4_500_000, 15_000_000, 210_000_000_0].map(shortRupees)).toEqual(["₹0", "₹45,000", "₹1.5 lakh", "₹2.1 crore"]);
  });
  it("draws clean lines above the highest value", () => {
    expect(chartTicks(0)).toEqual([0]);
    expect(chartTicks(100)).toEqual([0, 25, 50, 75, 100]);
    for (const n of [1, 3, 99, 1234, 98_765_400]) expect(chartTicks(n).at(-1)).toBeGreaterThanOrEqual(n);
    for (const n of [1, 3, 99, 1234, 98_765_400]) expect(chartTicks(n).length).toBeLessThanOrEqual(6);
  });
  it("leaves empty values out of an address", () => expect(link("/a", { x: "", y: null, z: 1, q: "a b" })).toBe("/a?z=1&q=a+b"));
});
