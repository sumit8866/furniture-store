import { describe, expect, it } from "vitest";
import { drawings } from "@/art/draw";
import { getListingPage, getNavigation } from "@/server/services/catalogue";
import { findBySlugs, getFacets } from "@/server/services/listing";
import { expectStockAgrees } from "./shop";
import { list, useTestStore } from "./setup";

const store = useTestStore();

const ids = (items: { id: number }[]) => items.map((i) => i.id);

describe("sample data", () => {
  it("fills every category and the stock totals agree", async () => {
    for (const room of await getNavigation()) for (const c of room.children) expect((await list(c.slug, { stock: "all" })).total, c.slug).toBeGreaterThan(0);
    await expectStockAgrees(store.db);
  });
  it("only uses pictures that exist", async () => {
    for (const { url } of (await store.db.productImages.distinct("url")).map((url) => ({ url }))) expect(Object.keys(drawings)).toContain(url.split("/")[2]);
  });
  it("marks every review as a sample", async () => expect(await store.db.reviews.count({ isSample: false })).toBe(0));
});

describe("category pages", () => {
  it("shows a room's own categories", async () => {
    const living = await list("living-room", { stock: "all" });
    const parts = await Promise.all(living.page.children.map((c) => list(c.slug, { stock: "all" })));
    expect(living.total).toBe(parts.reduce((sum, p) => sum + p.total, 0));
  });
  it("gives each product once across all pages", async () => {
    const first = await list("sofas", { stock: "all" });
    const seen: number[] = [];
    for (let page = 1; page <= first.pages; page++) seen.push(...ids((await list("sofas", { stock: "all", page: String(page) })).items));
    expect(new Set(seen).size).toBe(first.total);
    expect(seen.length).toBe(first.total);
  });
  it("hides sold-out products until asked", async () => {
    const all = await store.db.products.count();
    const soldOut = await store.db.products.count({ stock: 0 });
    expect(soldOut).toBeGreaterThan(0);
    let shown = 0;
    for (const room of await getNavigation()) {
      const r = await list(room.slug);
      shown += r.total;
      expect(r.items.every((i) => i.inStock)).toBe(true);
    }
    expect(shown).toBe(all - soldOut);
  });
  it("sorts by price and discount", async () => {
    const low = (await list("beds", { sort: "price-low" })).items.map((i) => i.pricePaise);
    expect(low).toEqual([...low].sort((a, b) => a - b));
    const high = (await list("beds", { sort: "price-high" })).items.map((i) => i.pricePaise);
    expect(high).toEqual([...high].sort((a, b) => b - a));
    const off = (await list("beds", { sort: "discount" })).items.map((i) => Math.floor((1 - i.pricePaise / i.mrpPaise) * 100));
    expect(off).toEqual([...off].sort((a, b) => b - a));
  });
  it("joins values of one filter with OR, and different filters with AND", async () => {
    const [blue, green, both] = await Promise.all([list("sofas", { colour: "Blue" }), list("sofas", { colour: "Green" }), list("sofas", { colour: ["Blue", "Green"] })]);
    expect(both.total).toBe(blue.total + green.total);
    const narrow = await list("sofas", { colour: "Blue", seats: "3 seater" });
    expect(narrow.total).toBeGreaterThan(0);
    expect(narrow.total).toBeLessThanOrEqual(blue.total);
  });
  it("keeps prices inside the chosen range", async () => {
    const r = await list("living-room", { min: "10000", max: "20000" });
    expect(r.total).toBeGreaterThan(0);
    expect(r.items.every((i) => i.pricePaise >= 1_000_000 && i.pricePaise <= 2_000_000)).toBe(true);
  });
  it("shows filter counts that match the result of choosing them", async () => {
    const start = { colour: "Blue", discount: "30" };
    const { page, query } = await list("sofas", start);
    const facets = await getFacets(page.scope, query, page);
    expect(facets.groups.length).toBeGreaterThan(2);
    for (const group of facets.groups) for (const v of group.values) expect((await list("sofas", { ...start, [group.key]: v.value })).total, `${group.key}=${v.value}`).toBe(v.count);
    for (const d of facets.discounts) expect((await list("sofas", { ...start, discount: String(d.percent) })).total).toBe(d.count);
  });
  it("keeps the same filter choices on screen when one is ticked", async () => {
    const names = async (params: Record<string, string>) => {
      const { page, query } = await list("sofas", params);
      return (await getFacets(page.scope, query, page)).groups.map((g) => [g.key, g.values.map((v) => v.value)]);
    };
    expect(await names({ colour: "Blue" })).toEqual(await names({}));
  });
  it("ignores broken characters in a filter", async () => {
    expect((await list("sofas", { colour: "Bl\0ue" })).total).toBe((await list("sofas")).total);
    expect(await findBySlugs(["\0", "", "no-such-product"])).toEqual([]);
  });
  it("treats attack text in a filter as plain text", async () => expect((await list("sofas", { colour: "Blue' or 1=1 --" })).total).toBe(0));
  it("returns nothing for an unknown page", async () => expect(await getListingPage("no-such-page")).toBeNull());
});
