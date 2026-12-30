import { describe, expect, it } from "vitest";
import { checkDelivery } from "@/server/services/delivery";
import { getBlocks, getCollectionCards } from "@/server/services/home";
import { getProduct, getSimilar } from "@/server/services/product";
import { useTestStore } from "./setup";

const store = useTestStore();

describe("product page", () => {
  it("links every colour and size button to a real product", async () => {
    const slugs = new Set((await store.db.products.find()).map((r) => r.slug));
    for (const slug of slugs) {
      const p = (await getProduct(slug))!;
      expect(p.images.length, slug).toBe(4);
      expect(p.warrantyPlans.length, slug).toBe(3);
      expect(p.options.length, slug).toBe(p.model.optionKeys.length);
      for (const group of p.options) {
        expect(group.values.filter((v) => v.selected).length, `${slug} ${group.key}`).toBe(1);
        for (const v of group.values) expect(slugs, v.slug).toContain(v.slug);
      }
    }
  });
  it("shows a rating that matches its reviews", async () => {
    const p = (await getProduct("mira-3-seater-fabric-sofa-in-moss-green"))!;
    const n = p.ratingBars.reduce((s, b) => s + b.count, 0);
    expect(n).toBe(p.model.ratingCount);
    expect(p.ratingBars.reduce((s, b) => s + b.count * b.stars, 0) / n).toBeCloseTo(p.model.ratingAverage, 1);
  });
  it("suggests other designs, one colour each", async () => {
    const p = (await getProduct("mira-3-seater-fabric-sofa-in-moss-green"))!;
    const names = (await getSimilar(p)).map((c) => c.name.split(" ")[0]);
    expect(names.length).toBeGreaterThan(2);
    expect(names).not.toContain("Mira");
    expect(new Set(names).size).toBe(names.length);
  });
  it("returns nothing for a broken address", async () => {
    for (const slug of ["\0", "", "../x", "a".repeat(5000)]) {
      expect(await getProduct(slug)).toBeNull();
      expect(await checkDelivery({ pincode: "380054", slug })).toBeNull();
    }
  });
  it("hides a product that is switched off", async () => {
    const slug = "tez-folding-study-table-in-teak";
    await store.db.products.update({ slug }, { isActive: false });
    expect(await getProduct(slug)).toBeNull();
    await store.db.products.update({ slug }, { isActive: true });
  });
});

describe("delivery check", () => {
  const slug = "mira-3-seater-fabric-sofa-in-moss-green";
  const now = new Date("2026-12-28T05:00:00Z");
  it("uses the most exact area for a pincode", async () => {
    expect(await checkDelivery({ pincode: "380054", slug, now })).toMatchObject({ status: "ok", place: "Ahmedabad", day: "2026-12-31", chargePaise: 0 });
    expect(await checkDelivery({ pincode: "382421", slug, now })).toMatchObject({ status: "ok", place: "", chargePaise: 99900 });
    expect(await checkDelivery({ pincode: "682555", slug, now })).toMatchObject({ status: "not-served", place: "Lakshadweep" });
    expect(await checkDelivery({ pincode: "682001", slug, now })).toMatchObject({ status: "ok", place: "Kochi" });
    expect(await checkDelivery({ pincode: "990001", slug, now })).toMatchObject({ status: "not-served" });
    expect(await checkDelivery({ pincode: "380054", slug: "nothing", now })).toBeNull();
  });
});

describe("home page", () => {
  it("loads every block and fills every slider", async () => {
    const blocks = await getBlocks("home");
    expect(blocks.length).toBe(await store.db.pageBlocks.count());
    for (const b of blocks) if (b.type === "products") expect((await getCollectionCards(b.collection)).length, b.collection).toBeGreaterThanOrEqual(5);
  });
  it("skips a block with a link to another website", async () => {
    const row = await store.db.pageBlocks.insert({ page: "test", type: "story", data: { title: "x", text: "x", linkText: "x", href: "//evil.example", image: "", imageAlt: "" } });
    const original = console.error;
    console.error = () => {};
    expect(await getBlocks("test")).toEqual([]);
    console.error = original;
    await store.db.pageBlocks.remove({ id: row.id });
  });
});
