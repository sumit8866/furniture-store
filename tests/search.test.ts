import { describe, expect, it } from "vitest";
import { parseListing } from "@/lib/listing";
import { listProducts } from "@/server/services/listing";
import { applySynonyms, resolveSearch, suggest } from "@/server/services/search";
import { useTestStore } from "./setup";

useTestStore();

describe("search", () => {
  const total = async (q: string) => {
    const found = await resolveSearch(q);
    return found ? { match: found.match, names: (await listProducts(found.scope, parseListing({ stock: "all" }, []))).items.map((i) => i.name) } : null;
  };
  it("finds beds without wardrobes", async () => {
    const r = (await total("bed"))!;
    expect(r.match).toBe("exact");
    expect(r.names.every((n) => /bed/i.test(n))).toBe(true);
  });
  it("understands other words for the same thing", async () => {
    expect((await total("couch"))!.names).toEqual((await total("sofa"))!.names);
    expect((await total("almirah"))!.names.every((n) => /wardrobe/i.test(n))).toBe(true);
  });
  it("finds wood when someone types wooden", async () => {
    const r = (await total("wooden bed"))!;
    expect(r.match).toBe("exact");
    expect(r.names.length).toBeGreaterThan(3);
    expect(r.names.every((n) => /bed/i.test(n))).toBe(true);
  });
  it("does not replace part of a word or replace twice", () => {
    const list = [{ term: "cot", replacement: "bed" }, { term: "desk", replacement: "study table" }, { term: "table", replacement: "x" }];
    expect(applySynonyms("cotton desk cots", list)).toBe("cotton study table bed");
  });
  it("forgives spelling mistakes", async () => {
    for (const [typed, want] of [["wardrob", /wardrobe/i], ["recliner chiar", /recliner/i], ["matres", null], ["bokshelf", /bookshelf/i]] as const) {
      const r = (await total(typed))!;
      if (want) expect(r.names[0], typed).toMatch(want);
      else expect(["none", "similar"]).toContain(r.match);
    }
  });
  it("still helps when only some words match", async () => {
    const r = (await total("purple dinosaur wardrobe"))!;
    expect(r.match).toBe("similar");
    expect(r.names[0]).toMatch(/wardrobe/i);
  });
  it("keeps the order and the count of similar products over all pages", async () => {
    const { scope } = (await resolveSearch("purple dinosaur sofa"))!;
    const all = [];
    const first = await listProducts(scope, parseListing({ stock: "all" }, []));
    for (let page = 1; page <= first.pages; page++) all.push(...(await listProducts(scope, parseListing({ stock: "all", page: String(page) }, []))).items);
    expect(all.length).toBe(first.total);
    expect(new Set(all.map((p) => p.id)).size).toBe(first.total);
    expect((await listProducts(scope, parseListing({ stock: "all", max: "20000" }, []))).total).toBeLessThan(first.total);
  });
  it("survives strange input", async () => {
    for (const q of ["!!!", "", "   ", "' & | ! :*", "<script>", "\\", "%", "a", "ab", "the", "सोफा", "x".repeat(500), Array(50).fill("sofa").join(" ")]) await expect(total(q), q).resolves.not.toThrow();
    expect((await total("zzqqxx"))!.match).toBe("none");
  });
  it("suggests categories, designs and products while typing", async () => {
    const r = await suggest("sof");
    expect(r.categories[0]!.href).toBe("/collection/sofas");
    expect(r.products.length).toBe(4);
    for (const d of r.designs) expect((await total(decodeURIComponent(d.href.split("q=")[1]!)))!.match, d.name).toBe("exact");
    expect(await suggest("s")).toEqual({ categories: [], designs: [], products: [] });
  });
});
