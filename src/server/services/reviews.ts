import "server-only";
import { getDb, type Tx } from "@/server/db/client";
import { Problem } from "@/lib/problem";

/* Reviews by people who bought the product here. Staff read each one before the shop shows it. */

/**
 * Works out the rating of a design again. As soon as one real review is approved, only real ones count,
 * so sample reviews never mix with the words of customers.
 */
export async function countRating(tx: Tx, modelId: number) {
  const approved = await tx.reviews.find({ modelId, status: "approved" }, { pick: ["rating", "isSample"] });
  const ratingIsSample = approved.length > 0 && approved.every((r) => r.isSample);
  const counted = approved.filter((r) => r.isSample === ratingIsSample);
  const average = counted.length ? counted.reduce((n, r) => n + r.rating, 0) / counted.length : 0;
  await tx.productModels.update({ id: modelId }, { ratingAverage: Math.round(average * 10) / 10, ratingCount: counted.length, ratingIsSample });
}

/** One line for each design a customer received, with the review they wrote, if any. */
export async function listBought(customerId: number) {
  const db = getDb();
  const [orders, own] = await Promise.all([db.orders.find({ customerId, status: "delivered" }, { sort: { deliveredAt: -1 }, pick: ["id", "deliveredAt"] }), db.reviews.find({ customerId })]);
  const items = await db.orderItems.find({ orderId: { $in: orders.map((o) => o.id) } }, { sort: { id: -1 } });
  const products = await db.products.find({ id: { $in: items.map((i) => i.productId) } }, { pick: ["id", "modelId", "slug", "isActive"] });
  const bought = orders.flatMap((o) =>
    items.filter((i) => i.orderId === o.id).map((i) => {
      const { modelId, slug, isActive } = products.find((p) => p.id === i.productId)!;
      return { productId: i.productId, modelId, slug, isActive, name: i.name, image: i.image, deliveredAt: o.deliveredAt };
    }),
  );
  return bought.filter((b, i) => bought.findIndex((x) => x.modelId === b.modelId) === i).map((b) => ({ ...b, review: own.find((r) => r.modelId === b.modelId) ?? null }));
}

/** The bought product behind a review page. Any colour or size of the design leads to it. */
export async function findBought(customerId: number, productId: number) {
  const product = await getDb().products.one({ id: productId }, { pick: ["modelId"] });
  return product ? ((await listBought(customerId)).find((b) => b.modelId === product.modelId) ?? null) : null;
}

/** Saves a new or changed review. It waits until staff approve it, also after a change. */
export async function saveReview(customerId: number, productId: number, input: { rating: number; title: string; body: string; author: string }, now = new Date()) {
  const bought = await findBought(customerId, productId);
  if (!bought) throw new Problem("You can review a product after we have delivered it to you.");
  await getDb().transaction(async (tx) => {
    await tx.productModels.lockOne({ id: bought.modelId });
    const values = { ...input, status: "pending" as const, reply: "", createdAt: now, productId: bought.productId };
    const mine = { modelId: bought.modelId, customerId };
    if ((await tx.reviews.update(mine, values)) === 0) await tx.reviews.insert({ ...values, ...mine });
    await countRating(tx, bought.modelId);
  });
}
