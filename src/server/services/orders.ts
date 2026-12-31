import "server-only";
import { getDb, type Db, type Tx } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { newOrderNumber } from "@/server/secrets";
import { shop } from "@/config/shop";
import { formatDay } from "@/lib/delivery";
import { formatPaise } from "@/lib/money";
import { ARRIVED, arrivedAt, type OrderStatus } from "@/lib/order-status";
import { Problem } from "@/lib/problem";
import { split } from "@/lib/tax";
import { lockCart, putBack, viewCart } from "./cart";
import { giveAllBack } from "./money";
import { getSettings } from "./settings";
import { lockProducts, moveStock, takeStock } from "./stock";

export type Order = Row<"orders">;

/** The database keeps money as whole paise up to a little over this. */
const MAX_TOTAL = 2_000_000_000;

/* Locks are always taken in this order: order, cart, products, coupon. That way two requests never block each other for good. */

/* ---------- Placing an order ---------- */

export type PlaceOrder = {
  customerId: number;
  addressId: number;
  method: "online" | "cod";
  /** The total the customer saw. If it is different now, we ask them to look again. */
  seenTotalPaise: number;
  checkoutKey: string;
  now?: Date;
};

export async function placeOrder(input: PlaceOrder): Promise<{ number: string; needsPayment: boolean }> {
  const now = input.now ?? new Date();
  await releaseUnpaid(now);
  return getDb().transaction(async (tx) => {
    const cart = await lockCart(tx, { customerId: input.customerId });
    const same = await tx.orders.one({ customerId: input.customerId, checkoutKey: input.checkoutKey });
    if (same) return { number: same.number, needsPayment: same.status === "awaiting_payment" };

    const customer = await tx.customers.one({ id: input.customerId });
    if (!customer || customer.blockedAt) throw new Problem("This account cannot place orders. Contact the store.");
    const rules = await getSettings(tx);
    if (input.method === "cod" ? !rules.payCash : !rules.payOnline) throw new Problem("This way to pay is turned off. Choose another one.");
    const address = await tx.addresses.one({ id: input.addressId, customerId: input.customerId });
    if (!address) throw new Problem("Choose a delivery address.");

    const view = await viewCart(tx, cart, { pincode: address.pincode, now, lock: true });
    const { lines, totals, delivery, coupon } = view;
    if (lines.length === 0) throw new Problem("Your cart is empty.");
    const blocked = lines.find((l) => l.problem);
    if (blocked) throw new Problem(`${blocked.name}: ${blocked.problem}`);
    if (delivery?.status !== "ok") throw new Problem(`We do not deliver to ${address.pincode} yet. Choose another address.`);
    if (totals.totalPaise !== input.seenTotalPaise) throw new Problem(`The total is now ${formatPaise(totals.totalPaise)}. Check the summary, then place the order again.`);
    if (totals.totalPaise > MAX_TOTAL) throw new Problem("This order is too large to place online. Contact the store.");
    if (input.method === "cod" && totals.totalPaise > rules.cashLimitPaise) throw new Problem(`Cash on delivery is only for orders up to ${formatPaise(rules.cashLimitPaise)}.`);

    const online = input.method === "online";
    const status = online ? ("awaiting_payment" as const) : ("placed" as const);
    const order = await tx.orders.insert({
        number: newOrderNumber(),
        customerId: input.customerId,
        status,
        method: input.method,
        checkoutKey: input.checkoutKey,
        mrpPaise: totals.mrpPaise,
        itemsPaise: totals.itemsPaise,
        warrantyPaise: totals.warrantyPaise,
        couponPaise: totals.couponPaise,
        deliveryPaise: delivery.chargePaise,
        totalPaise: totals.totalPaise,
        couponCode: coupon && !coupon.problem ? coupon.code : null,
        shipTo: { name: address.name, phone: address.phone, line1: address.line1, line2: address.line2, city: address.city, state: address.state, pincode: address.pincode },
        deliveryDay: delivery.day,
        payBy: online ? new Date(now.getTime() + shop.paymentMinutes * 60_000) : null,
        createdAt: now,
      });
    // The coupon is shared over the products by price, so one product can be returned at the right amount. A free delivery coupon belongs to the delivery.
    const shares = coupon && !coupon.problem && coupon.kind !== "delivery" ? split(totals.couponPaise, lines.map((l) => l.pricePaise * l.quantity)) : lines.map(() => 0);
    await tx.orderItems.insertMany(lines.map((l, i) => ({ orderId: order.id, productId: l.productId, sku: l.sku, slug: l.slug, name: l.name, image: l.image, mrpPaise: l.mrpPaise, pricePaise: l.pricePaise, years: l.years, warrantyPaise: l.warrantyPaise, quantity: l.quantity, couponPaise: shares[i]!, hsn: l.hsn, gstPercent: l.gstPercent })));
    await tx.orderEvents.insert({ orderId: order.id, status, note: online ? "Waiting for the payment" : "Pay in cash when it arrives", createdAt: now });
    await takeStock(tx, lines, { reason: "order", orderId: order.id });
    if (order.couponCode) {
      const used = await tx.coupons.one({ code: order.couponCode });
      await tx.couponUses.insert({ orderId: order.id, couponId: used!.id, customerId: input.customerId });
    }
    await tx.cartItems.remove({ cartId: cart.id });
    await tx.carts.update({ id: cart.id }, { couponCode: null, pincode: address.pincode });
    await tx.addresses.update({ id: address.id }, { usedAt: now });
    return { number: order.number, needsPayment: online };
  });
}

/* ---------- Cancelling ---------- */

/** Cancels an order that is already locked: stock and coupon go back, and money that was paid is marked for refund. */
export async function cancelLocked(tx: Tx, order: Order, reason: string, now: Date) {
  const unpaid = order.status === "awaiting_payment";
  const cart = await lockCart(tx, { customerId: order.customerId });
  const items = await tx.orderItems.find({ orderId: order.id });
  await lockProducts(tx, items.map((i) => i.productId));
  const taken = await tx.stockMovements.find({ orderId: order.id, reason: "order" });
  await moveStock(tx, taken.map((m) => ({ productId: m.productId, locationId: m.locationId, change: -m.change })), { reason: "order_cancelled", orderId: order.id });
  await tx.couponUses.remove({ orderId: order.id });
  await giveAllBack(tx, order, "Order cancelled", now);
  await tx.payments.update({ orderId: order.id, status: "created" }, { status: "failed", updatedAt: now });
  await tx.orders.update({ id: order.id }, { status: "cancelled", cancelReason: reason, payBy: null });
  await tx.orderEvents.insert({ orderId: order.id, status: "cancelled", note: reason, createdAt: now });
  if (unpaid) {
    // Nothing was bought, so the shopper gets the cart back as it was.
    await putBack(tx, cart.id, items);
    if (order.couponCode && !cart.couponCode) await tx.carts.update({ id: cart.id }, { couponCode: order.couponCode });
  }
}

/** Cancels orders whose time to pay has ended. Runs every minute and before each new order. */
export async function releaseUnpaid(now = new Date()): Promise<number> {
  let released = 0;
  // One order in each transaction, so this never holds two shoppers' carts at once.
  while (released < 100) {
    const found = await getDb().transaction(async (tx) => {
      // The change locks it. If somebody pays at this moment, one of the two starts again and sees the other.
      const late = await tx.orders.updateOne({ status: "awaiting_payment", payBy: { $lt: now } }, {}, undefined, { id: 1 });
      if (late) await cancelLocked(tx, late, "The payment was not finished in time", now);
      return Boolean(late);
    });
    if (!found) break;
    released++;
  }
  return released;
}

async function lockOrder(tx: Tx, customerId: number, number: string) {
  const order = await tx.orders.lockOne({ number, customerId });
  if (!order) throw new Problem("We could not find this order.");
  return order;
}

/** With onlyUnpaid, an order that was paid a moment ago stays as it is. */
export async function cancelOrder(input: { customerId: number; number: string; reason: string; onlyUnpaid?: boolean; now?: Date }) {
  const now = input.now ?? new Date();
  await getDb().transaction(async (tx) => {
    const order = await lockOrder(tx, input.customerId, input.number);
    if (order.status === "cancelled" || (input.onlyUnpaid && order.status !== "awaiting_payment")) return;
    if (order.status === "dispatched" || order.status === "delivered") throw new Problem("This order has already left our warehouse, so it cannot be cancelled here.");
    await cancelLocked(tx, order, input.reason, now);
  });
}

/** The customer says that the order arrived. The store still finishes the order, because it also counts the cash. */
export async function confirmArrival(input: { customerId: number; number: string; now?: Date }) {
  await getDb().transaction(async (tx) => {
    const order = await lockOrder(tx, input.customerId, input.number);
    if (order.status === "delivered") return;
    if (order.status !== "dispatched") throw new Problem("This order is not on the way.");
    if (arrivedAt(await tx.orderEvents.find({ orderId: order.id }, { sort: { id: 1 } }))) return;
    await tx.orderEvents.insert({ orderId: order.id, status: "dispatched", note: ARRIVED, createdAt: input.now ?? new Date() });
  });
}

/* ---------- Paying ---------- */

/** Starts one try to pay. A real payment service is opened with the amount from here, never with one from the browser. */
export async function startPayment(input: { customerId: number; number: string; gateway: string; now?: Date }) {
  const now = input.now ?? new Date();
  await releaseUnpaid(now);
  return getDb().transaction(async (tx) => {
    const order = await lockOrder(tx, input.customerId, input.number);
    if (order.status === "cancelled") throw new Problem("The time to pay has ended, so this order was cancelled. Your products are back in the cart.");
    if (order.status !== "awaiting_payment") throw new Problem("This order is already paid.");
    const payment = await tx.payments.insert({ orderId: order.id, gateway: input.gateway, amountPaise: order.totalPaise, createdAt: now, updatedAt: now });
    return { paymentId: payment.id, amountPaise: payment.amountPaise };
  });
}

/**
 * Saves what the payment service told us. It may tell us twice, or after the order was cancelled:
 * the second message changes nothing, and money for a cancelled order is marked for refund.
 */
export async function settlePayment(input: { paymentId: number; paid: boolean; gatewayPaymentId: string; amountPaise: number; now?: Date }): Promise<"paid" | "failed" | "refund_due"> {
  const now = input.now ?? new Date();
  return getDb().transaction(async (tx) => {
    const found = await tx.payments.one({ id: input.paymentId });
    if (!found) throw new Error(`Payment ${input.paymentId} does not exist.`);
    const order = (await tx.orders.lockOne({ id: found.orderId }))!;
    const payment = (await tx.payments.lockOne({ id: input.paymentId }))!;
    if (payment.status === "paid") return (await tx.refunds.has({ paymentId: payment.id })) ? "refund_due" : "paid";
    const save = (status: "paid" | "failed") => tx.payments.update({ id: payment.id }, { status, gatewayPaymentId: input.gatewayPaymentId, updatedAt: now });
    if (!input.paid) {
      await save("failed");
      return "failed";
    }
    if (input.amountPaise !== payment.amountPaise) throw new Error(`Payment ${payment.id}: expected ${payment.amountPaise} paise, got ${input.amountPaise}.`);
    await save("paid");
    if (order.status !== "awaiting_payment") {
      const reason = order.status === "cancelled" ? "Paid after the order was cancelled" : "Paid twice";
      await tx.refunds.insert({ orderId: order.id, paymentId: payment.id, amountPaise: payment.amountPaise, reason, createdAt: now });
      return "refund_due";
    }
    await tx.orders.update({ id: order.id }, { status: "placed", paidAt: now, payBy: null });
    await tx.orderEvents.insert({ orderId: order.id, status: "placed", note: "Payment received", createdAt: now });
    return "paid";
  });
}

/* ---------- Reading orders ---------- */

export async function listOrders(customerId: number) {
  const db = getDb();
  const rows = await db.orders.find({ customerId }, { sort: { createdAt: -1, id: -1 }, limit: 100, pick: ["id", "number", "status", "totalPaise", "deliveryDay", "createdAt"] });
  const items = await db.orderItems.find({ orderId: { $in: rows.map((o) => o.id) } }, { sort: { id: 1 }, pick: ["orderId", "name", "image", "quantity"] });
  return rows.map(({ id, ...o }) => ({ ...o, items: items.filter((i) => i.orderId === id).map(({ name, image, quantity }) => ({ name, image, quantity })), deliveryLabel: formatDay(o.deliveryDay) }));
}

const eventsOf = (orderId: number): Promise<{ status: OrderStatus; note: string; createdAt: Date }[]> =>
  getDb().orderEvents.find({ orderId }, { sort: { id: 1 }, pick: ["status", "note", "createdAt"] });

export async function getOrder(customerId: number, number: string, now = new Date()) {
  const db = getDb();
  const order = await db.orders.one({ number, customerId });
  if (!order) return null;
  const [items, events, refundRows, returnRows, paperRows, { returnDays }] = await Promise.all([
    db.orderItems.find({ orderId: order.id }, { sort: { id: 1 } }),
    eventsOf(order.id),
    db.refunds.find({ orderId: order.id }, { sort: { id: 1 }, pick: ["id", "status", "amountPaise", "reason", "reference", "sentAt"] }),
    listReturns(order.id),
    db.papers.find({ orderId: order.id }, { sort: { id: 1 }, pick: ["kind", "number"] }),
    getSettings(),
  ]);
  const { id: _id, customerId: _customer, checkoutKey: _key, ...shown } = order;
  const returnBy = order.deliveredAt && new Date(order.deliveredAt.getTime() + returnDays * 86_400_000);
  return {
    ...shown,
    deliveryLabel: formatDay(order.deliveryDay),
    items: items.map((i) => ({ ...i, returnable: i.quantity - returnRows.filter((r) => r.status !== "refused").flatMap((r) => r.items).filter((r) => r.itemId === i.id).reduce((n, r) => n + r.quantity, 0) })),
    events,
    arrivedAt: arrivedAt(events),
    refunds: refundRows,
    returns: returnRows,
    papers: paperRows,
    canCancel: ["awaiting_payment", "placed", "confirmed", "packed"].includes(order.status),
    /** The last moment to ask for a return, while there is still time. */
    returnBy: order.status === "delivered" && returnBy && returnBy > now ? returnBy : null,
  };
}

/** The pieces of some returns, with what was bought. */
export async function itemsBack(db: Db, returnIds: number[]) {
  const back = await db.returnItems.find({ returnId: { $in: returnIds } }, { sort: { orderItemId: 1 } });
  const bought = await db.orderItems.find({ id: { $in: back.map((b) => b.orderItemId) } }, { pick: ["id", "name", "productId"] });
  return back.map((b) => {
    const { name, productId } = bought.find((i) => i.id === b.orderItemId)!;
    return { returnId: b.returnId, itemId: b.orderItemId, quantity: b.quantity, productId, name };
  });
}

/** The returns of an order with their products. */
export async function listReturns(orderId: number) {
  const db = getDb();
  const rows = await db.returns.find({ orderId }, { sort: { id: 1 } });
  if (rows.length === 0) return [];
  const parts = await itemsBack(db, rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, items: parts.filter((i) => i.returnId === r.id) }));
}
export type OrderReturn = Awaited<ReturnType<typeof listReturns>>[number];

/** The invoice or a credit note of a customer's own order. */
export async function getPaper(customerId: number, orderNumber: string, paperNumber?: string) {
  const db = getDb();
  const order = await db.orders.one({ number: orderNumber, customerId }, { pick: ["id"] });
  return order && db.papers.one({ orderId: order.id, ...(paperNumber ? { number: paperNumber } : { kind: "invoice" }) }, { pick: ["kind", "number", "issuedAt", "data"] });
}
export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

/** The unpaid order a shopper may have left behind, so the cart page can offer to finish it. */
export async function findUnpaid(customerId: number) {
  return getDb().orders.one({ customerId, status: "awaiting_payment", payBy: { $gt: new Date() } }, { sort: { id: -1 }, pick: ["number", "totalPaise"] });
}

/** For the tracking page, without login. Needs the order number and the email of the account, and shows no address. */
export async function trackOrder(number: string, email: string) {
  const db = getDb();
  const order = await db.orders.one({ number });
  if (!order || !email || !(await db.customers.has({ id: order.customerId, email }))) return null;
  const { status, courier, trackingNumber, trackingUrl } = order;
  const shown = { number, status, courier, trackingNumber, trackingUrl, city: order.shipTo.city };
  return { ...shown, deliveryLabel: formatDay(order.deliveryDay), events: await eventsOf(order.id) };
}
