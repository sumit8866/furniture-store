import "server-only";
import { getDb, type Tx } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { contains, type Where } from "@/server/db/store";
import { countRating } from "@/server/services/reviews";
import { Problem } from "@/lib/problem";
import type { Staff } from "@/lib/staff";
import { record } from "./activity";

const PAGE = 20;
export const REVIEW_VIEWS = ["pending", "approved", "hidden"] as const;
export type ReviewView = (typeof REVIEW_VIEWS)[number];

export async function findReviews(f: { status: ReviewView; rating: number | null; search: string; page: number }) {
  const db = getDb();
  const like = contains(f.search);
  const where: Where<Row<"reviews">> = { status: f.status, ...(f.rating && { rating: f.rating }) };
  if (f.search) {
    const [modelIds, productIds] = await Promise.all([db.productModels.distinct("id", { name: like }), db.products.distinct("id", { name: like })]);
    where.$or = [{ modelId: { $in: modelIds } }, { productId: { $in: productIds } }, { author: like }, { title: like }, { body: like }];
  }
  const [found, total, counts, samples] = await Promise.all([db.reviews.find(where, { sort: { isSample: 1, id: -1 }, limit: PAGE, skip: (f.page - 1) * PAGE }), db.reviews.count(where), db.reviews.tally("status"), db.reviews.count({ isSample: true })]);
  const [models, products, customers] = await Promise.all([
    db.productModels.find({ id: { $in: found.map((r) => r.modelId) } }, { pick: ["id", "name"] }),
    db.products.find({ id: { $in: found.map((r) => r.productId) } } as Where<Row<"products">>, { pick: ["id", "name", "slug"] }),
    db.customers.find({ id: { $in: found.map((r) => r.customerId) } } as Where<Row<"customers">>, { pick: ["id", "phone"] }),
  ]);
  const rows = found.map(({ id, author, rating, title, body, reply, isSample, status, createdAt, customerId, ...r }) => {
    const product = products.find((p) => p.id === r.productId);
    return { id, author, rating, title, body, reply, isSample, status, createdAt, customerId, model: models.find((m) => m.id === r.modelId)!.name, product: product?.name ?? null, slug: product?.slug ?? null, phone: customers.find((c) => c.id === customerId)?.phone ?? null };
  });
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE)), samples, counts };
}

const nameOf = (r: { rating: number; author: string }, model: string) => `the ${r.rating}-star review of ${model} by ${r.author}`;

/** Locks the design first, so two decisions at once cannot leave a wrong rating. */
async function needReview(tx: Tx, id: number) {
  const row = await tx.reviews.one({ id }, { pick: ["modelId"] });
  const model = row && (await tx.productModels.lockOne({ id: row.modelId }));
  const review = await tx.reviews.lockOne({ id });
  if (!model || !review) throw new Problem("This review was deleted.");
  return { ...review, model: model.name };
}

export async function setReviewStatus(by: Staff, id: number, status: "approved" | "hidden") {
  await getDb().transaction(async (tx) => {
    const review = await needReview(tx, id);
    if (review.status === status) return;
    await tx.reviews.update({ id }, { status });
    await countRating(tx, review.modelId);
    await record(tx, by, { area: "reviews", text: `${status === "approved" ? "approved" : "hid"} ${nameOf(review, review.model)}`, href: `/admin/reviews?view=${status}` });
  });
}

export async function replyToReview(by: Staff, id: number, reply: string) {
  await getDb().transaction(async (tx) => {
    const review = await needReview(tx, id);
    if (review.isSample) throw new Problem("This is a sample review, so there is nobody to answer.");
    if (review.reply === reply) return;
    await tx.reviews.update({ id }, { reply });
    await record(tx, by, { area: "reviews", text: `${reply ? "answered" : "removed the answer to"} ${nameOf(review, review.model)}`, href: `/admin/reviews?view=${review.status}`, changes: { reply: [review.reply, reply] } });
  });
}

/** Deletes every sample review, for the day the store starts to sell for real. */
export async function deleteSampleReviews(by: Staff) {
  await getDb().transaction(async (tx) => {
    const gone = await tx.reviews.remove({ isSample: true });
    if (gone.length === 0) throw new Problem("There are no sample reviews left.");
    for (const modelId of [...new Set(gone.map((g) => g.modelId))].sort((a, b) => a - b)) await countRating(tx, modelId);
    await record(tx, by, { area: "reviews", text: `deleted all ${gone.length} sample reviews`, href: "/admin/reviews" });
  });
}
