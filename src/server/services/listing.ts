import "server-only";
import { getDb } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import type { Where } from "@/server/db/store";
import { DISCOUNTS, PAGE_SIZE, type ListingQuery } from "@/lib/listing";
import { isSlug } from "@/lib/slug";
import type { Facet, Facets, ProductCard } from "@/lib/types";

type ProductWhere = Where<Row<"products">>;
type Rule = Record<string, unknown>;

/** Which products a page is about, before the shopper adds any filters. "order" lists their ids, best match first. */
export type Scope = { where: ProductWhere; order?: number[] };

export const scopes = {
  categories: (ids: number[]): Scope => ({ where: { categoryId: { $in: ids } } }),
  collection: async (id: number): Promise<Scope> => ({ where: { id: { $in: await getDb().collectionProducts.distinct("productId", { collectionId: id }) } } }),
};

/** At least this many percent off. Written without a division, so 30% is never counted as 29.999%. */
const atLeast = (percent: number): Rule => ({ $gte: [{ $multiply: [{ $subtract: ["$mrpPaise", "$pricePaise"] }, 100] }, { $multiply: ["$mrpPaise", percent] }] });

async function pickRule(key: string, values: string[]): Promise<Rule> {
  const db = getDb();
  if (key === "brand") return { $in: ["$brandId", await db.brands.distinct("id", { slug: { $in: values } })] };
  if (key === "category") return { $in: ["$categoryId", await db.categories.distinct("id", { slug: { $in: values } })] };
  return { $in: [`$specs.${key}`, { $literal: values }] };
}

type Rules = Record<string, Rule>;
async function rulesOf(q: ListingQuery): Promise<Rules> {
  const rules: Rules = {};
  for (const [key, values] of Object.entries(q.picks)) rules[key] = await pickRule(key, values);
  const price = [...(q.minRupees !== null ? [{ $gte: ["$pricePaise", q.minRupees * 100] }] : []), ...(q.maxRupees !== null ? [{ $lte: ["$pricePaise", q.maxRupees * 100 + 99] }] : [])];
  if (price.length) rules.price = { $and: price };
  if (q.discount !== null) rules.discount = atLeast(q.discount);
  if (!q.includeSoldOut) rules.stock = { $gt: ["$stock", 0] };
  return rules;
}
/** Every active rule except the one named in skip. A filter's own counts must ignore that filter. */
const allOf = (rules: Rules, skip?: string): Rule => ({ $and: Object.entries(rules).filter(([key]) => key !== skip).map(([, rule]) => rule) });

export type CardOrder = { add?: Record<string, unknown>; by: Record<string, 1 | -1> };
const TAIL = { popularity: -1, id: 1 } as const;
/** Sorts products the way their ids are listed. */
export const inOrder = (ids: number[]) => ({ $indexOfArray: [ids, "$id"] });

function order(scope: Scope, q: ListingQuery): CardOrder {
  switch (q.sort) {
    case "price-low": return { by: { pricePaise: 1, ...TAIL } };
    case "price-high": return { by: { pricePaise: -1, ...TAIL } };
    case "discount": return { add: { percentOff: { $floor: { $divide: [{ $multiply: [{ $subtract: ["$mrpPaise", "$pricePaise"] }, 100] }, "$mrpPaise"] } } }, by: { percentOff: -1, ...TAIL } };
    case "new": return { add: { isNew: { $eq: ["$badge", "New"] } }, by: { isNew: -1, createdAt: -1, ...TAIL } };
    default: return soldOutLast(scope);
  }
}
export const soldOutLast = (scope: Scope): CardOrder => ({ add: { soldOut: { $eq: ["$stock", 0] }, ...(scope.order && { place: inOrder(scope.order) }) }, by: { soldOut: 1, ...(scope.order && { place: 1 as const }), ...TAIL } });

export async function findCards(where: ProductWhere, { add, by }: CardOrder, limit: number, offset = 0): Promise<ProductCard[]> {
  const db = getDb();
  const rows = await db.products.aggregate<Row<"products">>([
    { $match: { $and: [{ isActive: true }, where] } },
    ...(add ? [{ $addFields: add }] : []),
    { $sort: by },
    ...(offset ? [{ $skip: offset }] : []),
    { $limit: limit },
    { $project: { _id: 0, id: 1, slug: 1, name: 1, brandId: 1, modelId: 1, pricePaise: 1, mrpPaise: 1, badge: 1, stock: 1 } },
  ]);
  if (rows.length === 0) return [];
  const modelIds = [...new Set(rows.map((r) => r.modelId))];
  const [brands, models, images, colours] = await Promise.all([
    db.brands.find({ id: { $in: [...new Set(rows.map((r) => r.brandId))] } }, { pick: ["id", "name"] }),
    db.productModels.find({ id: { $in: modelIds } }, { pick: ["id", "ratingAverage", "ratingCount", "ratingIsSample"] }),
    db.productImages.find({ productId: { $in: rows.map((r) => r.id) }, sort: { $lt: 2 } }, { sort: { sort: 1 }, pick: ["productId", "url"] }),
    db.products.find({ modelId: { $in: modelIds }, isActive: true }, { pick: ["modelId", "swatch"] }),
  ]);
  return rows.map((r) => {
    const model = models.find((m) => m.id === r.modelId)!;
    const urls = images.filter((i) => i.productId === r.id).map((i) => i.url);
    return {
      id: r.id, slug: r.slug, name: r.name, brand: brands.find((b) => b.id === r.brandId)!.name, pricePaise: r.pricePaise, mrpPaise: r.mrpPaise, badge: r.badge,
      rating: model.ratingAverage, ratingCount: model.ratingCount, ratingIsSample: model.ratingIsSample,
      swatches: [...new Set(colours.filter((c) => c.modelId === r.modelId).map((c) => c.swatch))].sort(),
      image: urls[0] ?? "/art/cabinet/plain",
      imagePlain: urls[1] ?? urls[0] ?? "/art/cabinet/plain",
      inStock: r.stock > 0,
    };
  });
}

/** Cards in the same order as the given ids. Hidden and deleted products are left out. */
export const cardsById = async (ids: number[], limit = ids.length, only: ProductWhere = {}) => (ids.length ? findCards({ $and: [{ id: { $in: ids } }, only] }, { add: { place: inOrder(ids) }, by: { place: 1 } }, limit) : []);

/** Products in the same order as the given addresses. Unknown ones are left out. */
export async function findBySlugs(wanted: string[]) {
  const slugs = wanted.filter(isSlug);
  if (slugs.length === 0) return [];
  const items = await findCards({ slug: { $in: slugs } }, { by: { id: 1 } }, slugs.length);
  return items.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));
}

export async function listProducts(scope: Scope, q: ListingQuery) {
  const where: ProductWhere = { $and: [scope.where, { isActive: true }], $expr: allOf(await rulesOf(q)) };
  const [items, total] = await Promise.all([findCards(where, order(scope, q), PAGE_SIZE, (q.page - 1) * PAGE_SIZE), getDb().products.count(where)]);
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

const natural = new Intl.Collator("en", { numeric: true });
type Counted<K> = { _id: K; count: number };

/**
 * Filter choices with how many products each one would show. Every choice on the page is always
 * listed, with 0 when the other filters rule it out, so the filter panel never jumps around.
 */
export async function getFacets(scope: Scope, q: ListingQuery, options: { attributeKeys: string[]; showCategories: boolean }): Promise<Facets> {
  const db = getDb();
  const rules = await rulesOf(q);
  const matching = (rule: Rule) => ({ $sum: { $cond: [rule, 1, 0] } });
  const specs = (keys: string[], skip?: string) => [
    { $project: { fits: allOf(rules, skip), spec: { $filter: { input: { $objectToArray: "$specs" }, cond: { $in: ["$$this.k", { $literal: keys }] } } } } },
    { $unwind: "$spec" },
    { $group: { _id: { key: "$spec.k", value: "$spec.v" }, count: matching({ $eq: ["$fits", true] }) } },
  ];
  const touched = options.attributeKeys.filter((key) => q.picks[key]);
  const untouched = options.attributeKeys.filter((key) => !q.picks[key]);

  const [labels, brands, categories, [found]] = await Promise.all([
    db.attributes.find({ key: { $in: options.attributeKeys } }, { pick: ["key", "label"] }),
    db.brands.find({}, { pick: ["id", "slug", "name"] }),
    options.showCategories ? db.categories.find({}, { pick: ["id", "slug", "name"] }) : [],
    // All counts come from one look at the products.
    db.products.aggregate<Record<string, unknown[]>>([
      { $match: { $and: [scope.where, { isActive: true }] } },
      { $project: { _id: 0, brandId: 1, categoryId: 1, pricePaise: 1, mrpPaise: 1, stock: 1, specs: 1 } },
      {
        $facet: {
          plain: specs(untouched),
          ...Object.fromEntries(touched.map((key, i) => [`chosen${i}`, specs([key], key)])),
          brands: [{ $group: { _id: "$brandId", count: matching(allOf(rules, "brand")) } }],
          categories: [{ $group: { _id: "$categoryId", count: matching(allOf(rules, "category")) } }],
          price: [{ $match: { $expr: allOf(rules, "price") } }, { $group: { _id: null, min: { $min: "$pricePaise" }, max: { $max: "$pricePaise" } } }],
          discounts: [{ $match: { $expr: allOf(rules, "discount") } }, { $group: { _id: null, ...Object.fromEntries(DISCOUNTS.map((d) => [`d${d}`, matching(atLeast(d))])) } }],
          soldOut: [{ $match: { $expr: { $and: [allOf(rules, "stock"), { $eq: ["$stock", 0] }] } } }, { $count: "n" }],
        },
      },
    ]),
  ]);

  const part = <T>(name: string) => (found?.[name] ?? []) as unknown as T[];
  const counted = ["plain", ...touched.map((_, i) => `chosen${i}`)].flatMap((name) => part<Counted<{ key: string; value: string }>>(name));
  const [price] = part<{ min: number; max: number }>("price");
  const [discount] = part<Record<string, number>>("discounts");
  const [soldOut] = part<{ n: number }>("soldOut");
  const labelOf = new Map(labels.map((l) => [l.key, l.label]));
  const sorted = (values: Facet["values"]) => values.sort((a, b) => natural.compare(a.label, b.label));
  const named = (rows: Counted<number>[], names: { id: number; slug: string; name: string }[]) =>
    sorted(rows.flatMap((r) => names.filter((n) => n.id === r._id).map((n) => ({ value: n.slug, label: n.name, count: r.count }))));

  const groups: Facet[] = [
    { key: "category", label: "Category", values: named(part("categories"), categories) },
    ...options.attributeKeys.map((key) => ({
      key,
      label: labelOf.get(key) ?? key,
      values: sorted(counted.filter((row) => row._id.key === key).map((row) => ({ value: row._id.value, label: row._id.value, count: row.count }))),
    })),
    { key: "brand", label: "Brand", values: named(part("brands"), brands) },
  ].filter((group) => group.values.length > 1);

  return {
    groups,
    price: { minRupees: Math.floor((price?.min ?? 0) / 100), maxRupees: Math.ceil((price?.max ?? 0) / 100) },
    discounts: DISCOUNTS.map((percent) => ({ percent, count: discount?.[`d${percent}`] ?? 0 })).filter((d) => d.count > 0 || q.discount === d.percent),
    soldOut: soldOut?.n ?? 0,
  };
}
