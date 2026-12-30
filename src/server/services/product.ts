import "server-only";
import { cache } from "react";
import { getDb } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { buildOptions, type Sibling } from "@/lib/options";
import { isSlug } from "@/lib/slug";
import { runningCoupons } from "./cart";
import { getNavigation } from "./catalogue";
import { cardsById, findCards } from "./listing";

export type Spec = { key: string; label: string; value: string; isHighlight: boolean };

export const getStores = cache(() => getDb().locations.find({ kind: "store", isActive: true }, { sort: { sort: 1, id: 1 } }));

/** Offers to show on the home and product pages: coupons the store runs now, then bank offers. */
export const getOffers = cache(async () => {
  const db = getDb();
  const [couponRows, bankRows] = await Promise.all([
    db.coupons.find(runningCoupons(new Date()), { sort: { sort: 1, id: 1 }, pick: ["code", "title", "minOrderPaise"] }),
    db.bankOffers.find({ isActive: true }, { sort: { sort: 1, id: 1 }, pick: ["title", "minOrderPaise"] }),
  ]);
  return [...couponRows, ...bankRows.map((b) => ({ ...b, code: null }))];
});

export const getProduct = cache(async (slug: string) => {
  if (!isSlug(slug)) return null;
  const db = getDb();
  const product = await db.products.one({ slug, isActive: true });
  if (!product) return null;
  const [brand, category, model] = (await Promise.all([db.brands.one({ id: product.brandId }), db.categories.one({ id: product.categoryId }), db.productModels.one({ id: product.modelId })])) as [Row<"brands">, Row<"categories">, Row<"productModels">];
  // Samples show only until the first real review of the design is approved.
  const shown = { modelId: product.modelId, status: "approved" as const, isSample: model.ratingIsSample };

  const [images, attributes, siblingRows, reviewRows, ratingRows, plans, rooms] = await Promise.all([
    db.productImages.find({ productId: product.id }, { sort: { sort: 1 } }),
    db.attributes.find({}, { sort: { sort: 1 } }),
    db.products.find({ modelId: product.modelId, isActive: true }, { sort: { id: 1 }, pick: ["slug", "stock", "swatch", "specs"] }),
    db.reviews.find(shown, { sort: { createdAt: -1, id: -1 }, limit: 10, pick: ["id", "author", "rating", "title", "body", "isSample", "reply", "createdAt"] }),
    db.reviews.aggregate<{ _id: number; n: number }>([{ $match: shown }, { $group: { _id: "$rating", n: { $sum: 1 } } }]),
    db.warrantyPlans.find({ minPaise: { $lte: product.pricePaise }, maxPaise: { $gt: product.pricePaise } }, { sort: { years: 1 }, pick: ["years", "pricePaise"] }),
    getNavigation(),
  ]);

  const { optionKeys } = model;
  const labelOf = (key: string) => attributes.find((a) => a.key === key)?.label ?? key;
  const siblings: Sibling[] = siblingRows
    .map(({ specs, ...s }) => ({ ...s, values: Object.fromEntries(optionKeys.flatMap((key) => (specs[key] === undefined ? [] : [[key, specs[key]]]))) }))
    .filter((s) => Object.keys(s.values).length > 0);
  const self = siblings.find((s) => s.slug === product.slug);
  const options = self ? buildOptions(siblings, self, optionKeys).map((group) => ({ ...group, label: labelOf(group.key) })) : [];

  const specs: Spec[] = attributes.flatMap(({ key, label, unit, isHighlight }) => {
    const value = product.specs[key];
    return value === undefined ? [] : [{ key, label, value: unit ? `${value} ${unit}` : value, isHighlight }];
  });
  const room = rooms.find((r) => r.children.some((c) => c.id === product.categoryId)) ?? null;
  return { ...product, brand, category, model, images, specs, options, reviews: reviewRows, ratingBars: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: ratingRows.find((r) => r._id === stars)?.n ?? 0 })), warrantyPlans: plans, room };
});

export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProduct>>>;

/** Other designs from the same category, closest in price first. One colour per design. */
export async function getSimilar(product: { id: number; modelId: number; categoryId: number; pricePaise: number }) {
  const far = (p: { pricePaise: number }) => Math.abs(p.pricePaise - product.pricePaise);
  const rows = await getDb().products.find({ categoryId: product.categoryId, modelId: { $ne: product.modelId }, stock: { $gt: 0 }, isActive: true }, { pick: ["id", "modelId", "pricePaise", "popularity"] });
  rows.sort((a, b) => far(a) - far(b) || b.popularity - a.popularity || a.id - b.id);
  const best = rows.filter((r, i) => rows.findIndex((x) => x.modelId === r.modelId) === i);
  return cardsById(best.slice(0, 8).map((r) => r.id));
}

/** Products that go in the same room, used when the category has few other designs. */
export function getRoomPicks(product: { categoryId: number }, categoryIds: number[]) {
  return findCards({ categoryId: { $in: categoryIds, $ne: product.categoryId }, stock: { $gt: 0 }, badge: "Bestseller" }, { by: { popularity: -1, id: 1 } }, 8);
}

export async function getAllSlugs() {
  return (await getDb().products.find({ isActive: true }, { sort: { id: 1 }, pick: ["slug"] })).map((p) => p.slug);
}
