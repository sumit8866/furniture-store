import { stemmer } from "stemmer";
import type { Where, Store } from "./store";
import type { Row } from "./schema";

/** The start of each word, so "sofas" also finds "sofa" and "shelving" finds "shelves". */
export const stems = (text: string) => (text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(stemmer);

const IN_SEARCH = ["material", "upholstery", "storage", "mechanism", "shape"];

/** Writes the words the shop search looks at. Runs after a name, a group, a price or a spec changes. */
export async function refreshSearch(tx: Store, which: Where<Row<"products">>) {
  const rows = await tx.products.find(which, { pick: ["id", "name", "categoryId", "brandId", "pricePaise", "mrpPaise", "specs"] });
  if (rows.length === 0) return;
  const categories = new Map((await tx.categories.find()).map((c) => [c.id, c]));
  const brands = new Map((await tx.brands.find()).map((b) => [b.id, b.name]));
  const keys = (await tx.attributes.find({ key: { $in: IN_SEARCH } }, { sort: { sort: 1 }, pick: ["key"] })).map((a) => a.key);
  await tx.products.updateEach(
    rows.map((p) => {
      const category = categories.get(p.categoryId);
      const room = category?.parentId ? categories.get(category.parentId) : undefined;
      const sale = p.pricePaise < p.mrpPaise * 0.62 ? "sale" : undefined;
      const searchText = [p.name, category?.name, category?.singular, room?.name, brands.get(p.brandId), p.specs.colour, sale, ...keys.map((k) => p.specs[k])].filter(Boolean).join(" ").toLowerCase().replaceAll("wooden", "wood");
      return { where: { id: p.id }, set: { searchText, searchWords: [...new Set(stems(searchText))] } };
    }),
  );
}
