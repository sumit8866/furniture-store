import "server-only";
import { getDb, type Tx } from "@/server/db/client";
import { isTestMode, newToken } from "@/server/secrets";
import { formatPaise } from "@/lib/money";
import type { ReturnStatus } from "@/lib/order-status";
import { Problem } from "@/lib/problem";
import type { Staff } from "@/lib/staff";
import { oweRefund } from "@/server/services/money";
import { itemsBack, type Order } from "@/server/services/orders";
import { getSettings } from "@/server/services/settings";
import { lockProducts, moveStock, takeStock } from "@/server/services/stock";
import { record } from "./activity";
import { phonesOf } from "./orders";

/* A return goes: asked for → accepted → received and checked → finished with money back or a new piece. */

export type NewReturn = { number: string; items: { itemId: number; quantity: number }[]; reason: string; details: string; wants: "refund" | "replacement"; now?: Date };

/** A customer asks for a return of their own order, or staff do it for them after a call. */
export async function askReturn(who: { customerId: number } | { staff: Staff }, input: NewReturn): Promise<number> {
  const now = input.now ?? new Date();
  return getDb().transaction(async (tx) => {
    const order = await tx.orders.lockOne({ number: input.number, ...("customerId" in who && { customerId: who.customerId }) });
    if (!order) throw new Problem("We could not find this order.");
    if (order.status !== "delivered" || !order.deliveredAt) throw new Problem("You can return products after they are delivered.");
    const { returnDays } = await getSettings(tx);
    // Staff may accept a late return, because the store decides about exceptions.
    if ("customerId" in who && now.getTime() > order.deliveredAt.getTime() + returnDays * 86_400_000) throw new Problem(`The ${returnDays} days to ask for a return have ended. Contact the store.`);
    const wanted = input.items.filter((i) => i.quantity > 0);
    if (wanted.length === 0) throw new Problem("Choose at least one product.", "items");
    const items = await tx.orderItems.find({ orderId: order.id });
    const earlier = await itemsBack(tx, await tx.returns.distinct("id", { orderId: order.id, status: { $ne: "refused" } }));
    for (const w of wanted) {
      const item = items.find((i) => i.id === w.itemId);
      if (!item) throw new Problem("Choose products of this order.");
      const left = item.quantity - earlier.filter((e) => e.itemId === item.id).reduce((n, e) => n + e.quantity, 0);
      if (w.quantity > left) throw new Problem(left > 0 ? `${item.name}: you can return ${left} more.` : `${item.name}: a return was already asked for.`);
    }
    const made = await tx.returns.insert({ orderId: order.id, reason: input.reason, details: input.details, wants: input.wants, createdAt: now, updatedAt: now });
    await tx.returnItems.insertMany(wanted.map((w) => ({ returnId: made.id, orderItemId: w.itemId, quantity: w.quantity })));
    if ("staff" in who) await record(tx, who.staff, { area: "returns", text: `started a return for order ${order.number}`, href: `/admin/orders/${order.number}` });
    return made.id;
  });
}

/** Locks the order first and then the return, like everywhere else. */
async function lockReturn(tx: Tx, id: number, expected: ReturnStatus) {
  const found = await tx.returns.one({ id });
  if (!found) throw new Problem("This return was not found.");
  const order = await tx.orders.lockOne({ id: found.orderId });
  const row = await tx.returns.lockOne({ id });
  if (row!.status !== expected) throw new Problem("This return was changed by someone else. Look at it again.");
  const items = await itemsBack(tx, [id]);
  return { order: order!, row: row!, items };
}

const change = (by: Staff, id: number, expected: ReturnStatus, work: (tx: Tx, found: Awaited<ReturnType<typeof lockReturn>>) => Promise<string>) =>
  getDb().transaction(async (tx) => {
    const found = await lockReturn(tx, id, expected);
    await record(tx, by, { area: "returns", text: `${await work(tx, found)} for order ${found.order.number}`, href: `/admin/orders/${found.order.number}` });
  });

export function answerReturn(by: Staff, input: { id: number; accept: boolean; answer: string; now?: Date }) {
  return change(by, input.id, "requested", async (tx) => {
    if (!input.accept && !input.answer) throw new Problem("Write the reason. The customer sees it.", "answer");
    await tx.returns.update({ id: input.id }, { status: input.accept ? "approved" : "refused", answer: input.answer, updatedAt: input.now ?? new Date() });
    return input.accept ? "accepted a return" : "refused a return";
  });
}

/** The product is back and checked. Only good pieces go back on sale. */
export function receiveReturn(by: Staff, input: { id: number; backOnSale: boolean; locationId: number | null; now?: Date }) {
  return change(by, input.id, "approved", async (tx, { order, items }) => {
    if (input.backOnSale) {
      const place = input.locationId ? await tx.locations.one({ id: input.locationId }) : null;
      if (!place) throw new Problem("Choose where the product goes.", "locationId");
      await lockProducts(tx, items.map((i) => i.productId));
      for (const i of items) await moveStock(tx, [{ productId: i.productId, locationId: place.id, change: i.quantity }], { reason: "returned", orderId: order.id, returnId: input.id, staffId: by.id });
    }
    await tx.returns.update({ id: input.id }, { status: "received", updatedAt: input.now ?? new Date() });
    return `received a return${input.backOnSale ? " and put it back on sale" : " that cannot be sold again"}`;
  });
}

/** Ends a return with money back. */
export function finishWithRefund(by: Staff, input: { id: number; amountPaise: number; now?: Date }) {
  const now = input.now ?? new Date();
  return change(by, input.id, "received", async (tx, { order, items }) => {
    await oweRefund(tx, order, { amountPaise: input.amountPaise, reason: "Product returned", returnId: input.id, returned: items }, now);
    await tx.returns.update({ id: input.id }, { status: "closed", outcome: "refund", updatedAt: now });
    return `finished a return with a refund of ${formatPaise(input.amountPaise)}`;
  });
}

/** Ends a return with new pieces from stock. */
export function finishWithReplacement(by: Staff, input: { id: number; courier: string; trackingNumber: string; now?: Date }) {
  return change(by, input.id, "received", async (tx, { order, items }) => {
    const rows = await lockProducts(tx, items.map((i) => i.productId));
    for (const i of items) if ((rows.find((p) => p.id === i.productId)?.stock ?? 0) < items.filter((x) => x.productId === i.productId).reduce((n, x) => n + x.quantity, 0)) throw new Problem(`${i.name} is not in stock, so it cannot be replaced. Add stock or give the money back.`);
    await takeStock(tx, items, { reason: "replacement", orderId: order.id, returnId: input.id, staffId: by.id });
    await tx.returns.update({ id: input.id }, { status: "closed", outcome: "replacement", courier: input.courier, trackingNumber: input.trackingNumber, updatedAt: input.now ?? new Date() });
    return "sent a replacement";
  });
}

/** What the customer paid for the pieces of a return: price and warranty, less the coupon share. Delivery is added when everything came back. */
export function refundFor(order: Pick<Order, "deliveryPaise" | "couponPaise">, items: { id: number; quantity: number; pricePaise: number; warrantyPaise: number; couponPaise: number }[], back: { itemId: number; quantity: number }[]) {
  const pieces = items.reduce((sum, i) => {
    const quantity = back.find((b) => b.itemId === i.id)?.quantity ?? 0;
    return sum + Math.round((((i.pricePaise + i.warrantyPaise) * i.quantity - i.couponPaise) * quantity) / i.quantity);
  }, 0);
  const all = items.every((i) => back.find((b) => b.itemId === i.id)?.quantity === i.quantity);
  return pieces + (all ? order.deliveryPaise - (order.couponPaise - items.reduce((n, i) => n + i.couponPaise, 0)) : 0);
}

export async function listReturnsForStaff(open: boolean) {
  const db = getDb();
  const rows = await db.returns.find({ status: { $in: open ? ["requested", "approved", "received"] : ["refused", "closed"] } }, { sort: { id: open ? 1 : -1 }, limit: 200 });
  const [orders, items] = await Promise.all([db.orders.find({ id: { $in: rows.map((r) => r.orderId) } }, { pick: ["id", "number", "shipTo"] }), itemsBack(db, rows.map((r) => r.id))]);
  return rows.map(({ id, status, reason, wants, outcome, createdAt, orderId }) => {
    const order = orders.find((o) => o.id === orderId)!;
    return { id, status, reason, wants, outcome, createdAt, number: order.number, name: order.shipTo.name, items: items.filter((i) => i.returnId === id).map(({ name, quantity }) => ({ name, quantity })) };
  });
}

/* ---------- Sending refunds ---------- */

export async function listRefunds(status: "due" | "sent") {
  const db = getDb();
  const rows = await db.refunds.find({ status }, { sort: status === "due" ? { id: 1 } : { sentAt: -1 }, limit: 200 });
  const [orders, payments] = await Promise.all([db.orders.find({ id: { $in: rows.map((r) => r.orderId) } }), db.payments.find({ id: { $in: rows.map((r) => r.paymentId) } }, { pick: ["id", "gateway"] })]);
  const phoneOf = await phonesOf(orders);
  return rows.map(({ id, amountPaise, reason, status, reference, createdAt, sentAt, orderId, paymentId }) => {
    const order = orders.find((o) => o.id === orderId)!;
    return { id, amountPaise, reason, status, reference, createdAt, sentAt, number: order.number, method: order.method, name: order.shipTo.name, phone: phoneOf(order), gateway: payments.find((p) => p.id === paymentId)!.gateway };
  });
}

/** Writes down that the money was sent. In test mode the pretend bank gives the reference. */
export async function sendRefund(by: Staff, input: { id: number; reference: string; now?: Date }) {
  await getDb().transaction(async (tx) => {
    const found = await tx.refunds.one({ id: input.id });
    if (!found) throw new Problem("This refund was not found.");
    const order = await tx.orders.lockOne({ id: found.orderId });
    const reference = input.reference || (isTestMode() ? `test_${newToken().slice(0, 10)}` : "");
    if (!reference) throw new Problem("Write the reference number of the bank transfer.", "reference");
    const sent = await tx.refunds.updateOne({ id: input.id, status: "due" }, { status: "sent", reference, sentAt: input.now ?? new Date() });
    if (!sent) throw new Problem("This refund was already sent.");
    await record(tx, by, { area: "refunds", text: `sent ${formatPaise(sent.amountPaise)} back for order ${order!.number}`, href: `/admin/orders/${order!.number}`, changes: { reference: ["", reference] } });
  });
}

/** Where returned products can go, with the warehouses first. */
export const listLocations = async () => (await getDb().locations.find({}, { sort: { id: 1 }, pick: ["id", "name", "kind", "city"] })).sort((a, b) => Number(a.kind === "store") - Number(b.kind === "store"));
export const shelvesOf = (productId: number) => getDb().inventory.find({ productId }, { pick: ["locationId", "quantity"] });
