import { describe, expect, it } from "vitest";
import { deliveryDay, formatDay } from "@/lib/delivery";
import { countActive, listingParams, parseListing, togglePick } from "@/lib/listing";
import { discountPercent, formatPaise } from "@/lib/money";
import { buildOptions, type Sibling } from "@/lib/options";
import { slugify } from "@/lib/slug";
import { shade } from "@/art/draw";

const none = new Set<string>();
/** Indian time, for example ist("2026-12-28", 10). */
const ist = (day: string, hour: number, minute = 0) => new Date(Date.parse(`${day}T00:00:00Z`) + (hour * 60 + minute - 330) * 60_000);

describe("delivery date", () => {
  it("adds packing days and travel days", () => {
    // Monday 10 am, pack Tuesday, arrive Thursday.
    expect(deliveryDay({ now: ist("2026-12-28", 10), packDays: 1, transitDays: 2, holidays: none })).toBe("2026-12-31");
  });
  it("starts the next day from 2 pm", () => {
    const base = { packDays: 1, transitDays: 2, holidays: none };
    expect(deliveryDay({ ...base, now: ist("2026-12-28", 13, 59) })).toBe("2026-12-31");
    expect(deliveryDay({ ...base, now: ist("2026-12-28", 14) })).toBe("2027-01-01");
  });
  it("uses the Indian calendar day, not the server's", () => {
    // 11 pm on 27 December in UTC is already 4:30 am on Monday the 28th in India.
    expect(deliveryDay({ now: new Date("2026-12-27T23:00:00Z"), packDays: 1, transitDays: 2, holidays: none })).toBe("2026-12-31");
  });
  it("never packs or delivers on a Sunday or a holiday", () => {
    // Saturday 2 January: packing falls on Sunday, so it moves to Monday.
    expect(deliveryDay({ now: ist("2027-01-02", 9), packDays: 1, transitDays: 1, holidays: none })).toBe("2027-01-05");
    expect(deliveryDay({ now: ist("2027-01-02", 9), packDays: 1, transitDays: 1, holidays: new Set(["2027-01-05"]) })).toBe("2027-01-06");
    expect(new Date(`${deliveryDay({ now: ist("2026-12-31", 9), packDays: 1, transitDays: 2, holidays: none })}T00:00:00Z`).getUTCDay()).not.toBe(0);
  });
  it("writes the day in words", () => expect(formatDay("2026-12-29")).toMatch(/Tuesday,? 29 December/));
});

describe("money", () => {
  it("uses Indian commas and hides empty paise", () => {
    expect(formatPaise(12_499_900)).toBe("₹1,24,999");
    expect(formatPaise(49_950)).toBe("₹499.50");
  });
  it("rounds the discount down, so it is never overstated", () => {
    expect(discountPercent(3499900, 5499900)).toBe(36);
    expect(discountPercent(100, 100)).toBe(0);
  });
});

describe("filters in the address", () => {
  const keys = ["brand", "colour"];
  it("reads and writes the same settings", () => {
    const text = "brand=a&colour=Blue&colour=Red&min=1000&max=9000&discount=30&stock=all&sort=price-low&page=3";
    expect(listingParams(parseListing(new URLSearchParams(text), keys)).toString()).toBe(text);
  });
  it("ignores unknown filters and broken values", () => {
    const q = parseListing({ hack: "1", colour: ["Blue", "Blue", ""], min: "-5", max: "abc", discount: "33", sort: "x", page: "0" }, keys);
    expect(q).toEqual({ picks: { colour: ["Blue"] }, minRupees: null, maxRupees: null, discount: null, includeSoldOut: false, sort: "popular", page: 1 });
  });
  it("swaps a price range typed the wrong way round", () => {
    expect(parseListing({ min: "9000", max: "1000" }, keys)).toMatchObject({ minRupees: 1000, maxRupees: 9000 });
  });
  it("goes back to page 1 when a filter changes", () => {
    const q = togglePick(parseListing({ colour: "Blue", page: "4" }, keys), "colour", "Red");
    expect(q).toMatchObject({ picks: { colour: ["Blue", "Red"] }, page: 1 });
    expect(togglePick(togglePick(q, "colour", "Red"), "colour", "Blue").picks).toEqual({});
    expect(countActive(q)).toBe(2);
  });
});

describe("colour and size buttons", () => {
  const make = (slug: string, finish: string, size: string, stock = 5): Sibling => ({ slug, stock, swatch: `#${slug}`, values: { finish, size } });
  const all = [make("oak-l", "Oak", "L"), make("oak-s", "Oak", "S"), make("teak-l", "Teak", "L"), make("wenge-s", "Wenge", "S", 0)];
  it("keeps the other choice when it can", () => {
    const [finish, size] = buildOptions(all, all[0]!, ["finish", "size"]);
    expect(finish!.values.map((v) => v.slug)).toEqual(["oak-l", "teak-l", "wenge-s"]);
    expect(size!.values.map((v) => v.slug)).toEqual(["oak-l", "oak-s"]);
    expect(finish!.values[2]).toMatchObject({ inStock: false, selected: false });
  });
});

it("makes safe web addresses", () => expect(slugify("Ghar & Grain: 3 Seater (Teal)")).toBe("ghar-and-grain-3-seater-teal"));
it("mixes colours", () => expect([shade("#000000", 0.5), shade("#ffffff", -1)]).toEqual(["#808080", "#000000"]));
