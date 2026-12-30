import "server-only";
import { getDb } from "@/server/db/client";
import { indianDay } from "@/lib/dates";
import { dayStart } from "./orders";

/* Sales figures. A sale is an order that was paid or will be paid on delivery, and was not cancelled. Days are Indian days. */

const SOLD = { status: { $nin: ["awaiting_payment", "cancelled"] } };
const DAY = 86_400_000;

type Sums = { orders: number; sales: number };
type Group = { name: string; pieces: number; sales: number };

export async function getSales(from: string, to: string) {
  const db = getDb();
  const [start, end] = [dayStart(from), new Date(dayStart(to).getTime() + DAY)];
  const before = new Date(start.getTime() - (end.getTime() - start.getTime()));
  const within = (a: Date, b: Date) => ({ createdAt: { $gte: a, $lt: b } });
  const sums = { orders: { $sum: 1 }, sales: { $sum: "$totalPaise" } };
  const total = async (a: Date, b: Date): Promise<Sums> => (await db.orders.aggregate<Sums>([{ $match: { ...SOLD, ...within(a, b) } }, { $group: { _id: null, ...sums } }, { $project: { _id: 0 } }]))[0] ?? { orders: 0, sales: 0 };
  const best = (groups: Map<string, Group>) => [...groups.values()].sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name)).slice(0, 8);

  const [now, last, days, items, products, categories, brands, refunds] = await Promise.all([
    total(start, end),
    total(before, start),
    db.orders.aggregate<Sums & { day: string }>([{ $match: { ...SOLD, ...within(start, end) } }, { $group: { _id: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: "Asia/Kolkata" } }, ...sums } }, { $project: { _id: 0, day: "$_id", orders: 1, sales: 1 } }]),
    // What each product brought in, after its share of the coupon.
    db.orders.aggregate<{ _id: { name: string; productId: number }; pieces: number; sales: number }>([
      { $match: { ...SOLD, ...within(start, end) } },
      { $lookup: { from: "orderItems", localField: "id", foreignField: "orderId", as: "item" } },
      { $unwind: "$item" },
      { $group: { _id: { name: "$item.name", productId: "$item.productId" }, pieces: { $sum: "$item.quantity" }, sales: { $sum: { $subtract: [{ $multiply: [{ $add: ["$item.pricePaise", "$item.warrantyPaise"] }, "$item.quantity"] }, "$item.couponPaise"] } } } },
    ]),
    db.products.find({}, { pick: ["id", "categoryId", "brandId"] }),
    db.categories.find({}, { pick: ["id", "name"] }),
    db.brands.find({}, { pick: ["id", "name"] }),
    db.refunds.find(within(start, end), { pick: ["amountPaise"] }),
  ]);
  const productOf = new Map(products.map((p) => [p.id, p]));
  const categoryOf = new Map(categories.map((c) => [c.id, c.name]));
  const brandOf = new Map(brands.map((b) => [b.id, b.name]));
  const grouped = (nameOf: (item: { name: string; productId: number }) => string) => {
    const groups = new Map<string, Group>();
    for (const i of items) {
      const name = nameOf(i._id);
      const group = groups.get(name) ?? { name, pieces: 0, sales: 0 };
      groups.set(name, { name, pieces: group.pieces + i.pieces, sales: group.sales + i.sales });
    }
    return best(groups);
  };
  const list: (Sums & { day: string })[] = [];
  for (let t = start.getTime(); t < end.getTime(); t += DAY) {
    const day = indianDay(new Date(t));
    list.push(days.find((d) => d.day === day) ?? { day, orders: 0, sales: 0 });
  }
  return {
    now, last, days: list,
    byProduct: grouped((i) => i.name),
    byCategory: grouped((i) => categoryOf.get(productOf.get(i.productId)!.categoryId)!),
    byBrand: grouped((i) => brandOf.get(productOf.get(i.productId)!.brandId)!),
    refundedPaise: refunds.reduce((n, r) => n + r.amountPaise, 0),
  };
}
export type Sales = Awaited<ReturnType<typeof getSales>>;

/** Work that waits for someone, for the start page. */
export async function countWork() {
  const db = getDb();
  const [returns, due, enquiries, reviews] = await Promise.all([db.returns.tally("status"), db.refunds.find({ status: "due" }, { pick: ["amountPaise"] }), db.enquiries.tally("status"), db.reviews.count({ status: "pending" })]);
  return {
    returnsNew: returns.requested ?? 0,
    returnsOpen: (returns.approved ?? 0) + (returns.received ?? 0),
    refunds: due.length,
    refundPaise: due.reduce((n, r) => n + r.amountPaise, 0),
    enquiriesNew: enquiries.new ?? 0,
    enquiriesOpen: enquiries.open ?? 0,
    reviews,
  };
}
