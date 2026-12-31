import "server-only";
import { getDb, type Tx } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { contains, type Where } from "@/server/db/store";
import { formatDay } from "@/lib/delivery";
import { arrivedAt, NEXT_STEP, STATUS_TEXT, type OrderStatus } from "@/lib/order-status";
import { Problem } from "@/lib/problem";
import { formatPaise } from "@/lib/money";
import type { Staff } from "@/lib/staff";
import { cancelLocked, listReturns, type Order } from "@/server/services/orders";
import { makeInvoice, oweRefund } from "@/server/services/money";
import { record } from "./activity";

const page = (number: string) => `/admin/orders/${number}`;

export async function lockByNumber(tx: Tx, number: string) {
  const order = await tx.orders.lockOne({ number });
  if (!order) throw new Problem("This order was not found.");
  return order;
}

/* ---------- Moving an order ---------- */

export type Shipment = { courier: string; trackingNumber: string; trackingUrl: string };

/** Moves an order one step. "from" is the step the staff member saw, so two people cannot move it twice. */
export async function moveOrder(by: Staff, input: { number: string; from: OrderStatus; shipment?: Shipment; now?: Date }) {
  const now = input.now ?? new Date();
  await getDb().transaction(async (tx) => {
    const order = await lockByNumber(tx, input.number);
    const next = NEXT_STEP[input.from];
    if (order.status !== input.from || !next) throw new Problem(`This order was changed by someone else. It is now: ${STATUS_TEXT[order.status]}.`);
    const { to } = next;
    const change: Partial<Order> = { status: to };
    let note = "";
    if (to === "packed") await makeInvoice(tx, order, now);
    if (to === "dispatched") {
      if (!input.shipment) throw new Problem("Add the courier first.");
      Object.assign(change, input.shipment);
      note = `Sent with ${input.shipment.courier}`;
    }
    if (to === "delivered") {
      Object.assign(change, { deliveredAt: now, deliveryProblem: "" });
      if (order.method === "cod") {
        // Cash is money too: it is written down here, so it can be refunded and counted like any other payment.
        await tx.payments.insert({ orderId: order.id, gateway: "cash", amountPaise: order.totalPaise, status: "paid", createdAt: now, updatedAt: now });
        change.paidAt = now;
        note = "Paid in cash";
      }
    }
    await tx.orders.update({ id: order.id }, change);
    await tx.orderEvents.insert({ orderId: order.id, status: to, note, createdAt: now });
    await record(tx, by, { area: "orders", text: `moved order ${order.number} to "${STATUS_TEXT[to]}"`, href: page(order.number) });
  });
}

/** Moves many orders at once. Each one is separate, so one problem does not stop the others. */
export async function moveMany(by: Staff, numbers: string[], from: "placed" | "confirmed") {
  const failed: string[] = [];
  for (const number of numbers) {
    try {
      await moveOrder(by, { number, from });
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      failed.push(number);
    }
  }
  return { done: numbers.length - failed.length, failed };
}

/** The courier came back without delivering. The order stays on the way, with a new date when there is one. */
export async function deliveryFailed(by: Staff, input: { number: string; problem: string; newDay: string | null; now?: Date }) {
  const now = input.now ?? new Date();
  await getDb().transaction(async (tx) => {
    const order = await lockByNumber(tx, input.number);
    if (order.status !== "dispatched") throw new Problem("This order is not on the way.");
    await tx.orders.update({ id: order.id }, { deliveryTries: order.deliveryTries + 1, deliveryProblem: input.problem, ...(input.newDay && { deliveryDay: input.newDay }) });
    await tx.orderEvents.insert({ orderId: order.id, status: "dispatched", note: `Could not deliver: ${input.problem}`, createdAt: now });
    await record(tx, by, { area: "orders", text: `wrote down a failed delivery of order ${order.number}: ${input.problem}`, href: page(order.number) });
  });
}

/** Cancels an order. One that is already on the way can be cancelled only when the products are back in the warehouse. */
export async function cancelByStaff(by: Staff, input: { number: string; reason: string; cameBack?: boolean; now?: Date }) {
  const now = input.now ?? new Date();
  await getDb().transaction(async (tx) => {
    const order = await lockByNumber(tx, input.number);
    if (order.status === "cancelled") throw new Problem("This order is already cancelled.");
    if (order.status === "delivered") throw new Problem("This order was delivered. Start a return instead.");
    if (order.status === "dispatched" && !input.cameBack) throw new Problem("This order is on the way. Cancel it after the products are back.");
    if (order.status !== "dispatched" && input.cameBack) throw new Problem("This order is not on the way.");
    await cancelLocked(tx, order, input.reason, now);
    await record(tx, by, { area: "orders", text: `cancelled order ${order.number}: ${input.reason}`, href: page(order.number) });
  });
}

/** Corrects the name, phone or street. The pincode sets the price and date of delivery, so it cannot change here. */
export async function changeAddress(by: Staff, input: { number: string; name: string; phone: string; line1: string; line2: string }) {
  await getDb().transaction(async (tx) => {
    const order = await lockByNumber(tx, input.number);
    if (order.status !== "placed" && order.status !== "confirmed" && order.status !== "awaiting_payment") throw new Problem("The invoice is already made, so the address cannot change any more.");
    const { number: _number, ...address } = input;
    await tx.orders.update({ id: order.id }, { shipTo: { ...order.shipTo, ...address } });
    await record(tx, by, { area: "orders", text: `corrected the address of order ${order.number}`, href: page(order.number) });
  });
}

export async function addNote(by: Staff, input: { number: string; text: string }) {
  await getDb().transaction(async (tx) => {
    const order = await lockByNumber(tx, input.number);
    await tx.orderNotes.insert({ orderId: order.id, staffName: by.name, text: input.text });
  });
}

/** Gives back part of the money while the customer keeps the products, for example for a scratch or a late delivery. */
export async function giveBack(by: Staff, input: { number: string; amountPaise: number; reason: string; now?: Date }) {
  await getDb().transaction(async (tx) => {
    const order = await lockByNumber(tx, input.number);
    await oweRefund(tx, order, { amountPaise: input.amountPaise, reason: input.reason }, input.now ?? new Date());
    await record(tx, by, { area: "refunds", text: `marked ${formatPaise(input.amountPaise)} of order ${order.number} for refund: ${input.reason}`, href: page(order.number) });
  });
}

/* ---------- Finding orders ---------- */

export const ORDER_VIEWS = ["all", "placed", "confirmed", "packed", "dispatched", "problem", "delivered", "cancelled", "awaiting_payment"] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];
export const PAGE_SIZE = 25;

const today = (now: Date) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
/** On the way with a failed delivery, or not delivered by the promised day. */
type OrderWhere = Where<Row<"orders">>;
const isProblem = (now: Date): OrderWhere => ({ $or: [{ status: "dispatched", deliveryProblem: { $ne: "" } }, { status: { $in: ["placed", "confirmed", "packed", "dispatched"] }, deliveryDay: { $lt: today(now) } }] });
const inView = (view: OrderView, now: Date): OrderWhere => (view === "all" ? {} : view === "problem" ? isProblem(now) : { status: view });

async function matches(search: string): Promise<OrderWhere> {
  if (!search) return {};
  const digits = search.replace(/\D/g, "").slice(-10);
  const callers = digits.length >= 4 ? await getDb().customers.distinct("id", { phone: contains(digits) }) : [];
  return { $or: [{ number: contains(search) }, { "shipTo.name": contains(search) }, ...(digits.length >= 4 ? [{ customerId: { $in: callers } }, { "shipTo.phone": contains(digits) }] : [])] };
}

export type OrderFilter = { view: OrderView; search: string; from: string | null; to: string | null; page: number };

/** The start of an Indian day, as a moment in time. */
export const dayStart = (day: string) => new Date(`${day}T00:00:00+05:30`);
const between = (f: { from: string | null; to: string | null }): OrderWhere => ({ $and: [f.from ? { createdAt: { $gte: dayStart(f.from) } } : {}, f.to ? { createdAt: { $lt: new Date(dayStart(f.to).getTime() + 86_400_000) } } : {}] });
const filterOf = async (f: Pick<OrderFilter, "view" | "search" | "from" | "to">, now: Date): Promise<OrderWhere> => ({ $and: [inView(f.view, now), await matches(f.search), between(f)] });

/** The phone of the account, or the one on the parcel when the account has none. */
export async function phonesOf(rows: Pick<Row<"orders">, "customerId" | "shipTo">[]) {
  const accounts = new Map((await getDb().customers.find({ id: { $in: rows.map((o) => o.customerId) } }, { pick: ["id", "phone"] })).map((c) => [c.id, c.phone]));
  return (o: Pick<Row<"orders">, "customerId" | "shipTo">) => accounts.get(o.customerId) || o.shipTo.phone;
}

/** Which orders on the way were confirmed by the customer, so staff can finish them. */
export async function findArrived(): Promise<Set<number>> {
  const db = getDb();
  const open = await db.orders.distinct("id", { status: "dispatched" });
  const events = Map.groupBy(await db.orderEvents.find({ orderId: { $in: open }, status: "dispatched" }, { sort: { id: 1 } }), (e) => e.orderId);
  return new Set(open.filter((id) => arrivedAt(events.get(id) ?? [])));
}

export async function findOrders(f: OrderFilter, now = new Date()) {
  const db = getDb();
  const where = await filterOf(f, now);
  // Work waiting for staff shows the oldest order first. Other lists show the newest first.
  const oldest = ["placed", "confirmed", "packed", "problem"].includes(f.view);
  const [found, total] = await Promise.all([db.orders.find(where, { sort: { id: oldest ? 1 : -1 }, limit: PAGE_SIZE, skip: (f.page - 1) * PAGE_SIZE }), db.orders.count(where)]);
  const [items, phoneOf, arrived] = await Promise.all([db.orderItems.find({ orderId: { $in: found.map((o) => o.id) } }, { pick: ["orderId", "quantity"] }), phonesOf(found), found.some((o) => o.status === "dispatched") ? findArrived() : new Set<number>()]);
  const rows = found.map((o) => ({
    number: o.number, status: o.status, method: o.method, totalPaise: o.totalPaise, createdAt: o.createdAt, deliveryDay: o.deliveryDay, deliveryProblem: o.deliveryProblem, name: o.shipTo.name, city: o.shipTo.city, phone: phoneOf(o),
    pieces: items.filter((i) => i.orderId === o.id).reduce((n, i) => n + i.quantity, 0),
    arrived: arrived.has(o.id),
    isLate: o.deliveryDay < today(now) && ["placed", "confirmed", "packed", "dispatched"].includes(o.status),
  }));
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** How many orders are in each step, for the tabs and the start page. */
export async function countOrders(now = new Date()): Promise<Record<OrderView, number>> {
  const { orders } = getDb();
  const [counts, problem] = await Promise.all([orders.tally("status"), orders.count(isProblem(now))]);
  const none = { placed: 0, confirmed: 0, packed: 0, dispatched: 0, delivered: 0, cancelled: 0, awaiting_payment: 0 };
  return { ...none, ...counts, all: Object.values(counts).reduce((n, c) => n + c, 0), problem };
}

/** One order with everything staff need to work on it. */
export async function getOrderForStaff(number: string) {
  const db = getDb();
  const order = await db.orders.one({ number });
  if (!order) return null;
  const [customer, items, events, notes, payRows, refundRows, returnRows, paperRows, taken, places, before] = await Promise.all([
    db.customers.one({ id: order.customerId }, { pick: ["id", "name", "phone", "email", "blockedAt"] }),
    db.orderItems.find({ orderId: order.id }, { sort: { id: 1 } }),
    db.orderEvents.find({ orderId: order.id }, { sort: { id: 1 }, pick: ["status", "note", "createdAt"] }),
    db.orderNotes.find({ orderId: order.id }, { sort: { id: 1 } }),
    db.payments.find({ orderId: order.id }, { sort: { id: 1 } }),
    db.refunds.find({ orderId: order.id }, { sort: { id: 1 } }),
    listReturns(order.id),
    db.papers.find({ orderId: order.id }, { sort: { id: 1 } }),
    db.stockMovements.find({ orderId: order.id, reason: "order" }, { sort: { locationId: 1 } }),
    db.locations.find({}, { pick: ["id", "name"] }),
    db.orders.count({ customerId: order.customerId, id: { $lt: order.id } }),
  ]);
  const paid = payRows.filter((p) => p.status === "paid").reduce((n, p) => n + p.amountPaise, 0);
  return {
    ...order,
    deliveryLabel: formatDay(order.deliveryDay),
    customer: { ...customer!, ordersBefore: before },
    items: items.map((i) => ({
      ...i,
      shelves: taken.filter((t) => t.productId === i.productId).map((t) => ({ location: places.find((p) => p.id === t.locationId)!.name, quantity: -t.change })),
      returnable: i.quantity - returnRows.filter((r) => r.status !== "refused").flatMap((r) => r.items).filter((r) => r.itemId === i.id).reduce((n, r) => n + r.quantity, 0),
    })),
    arrivedAt: arrivedAt(events),
    events, notes, payments: payRows, refunds: refundRows, returns: returnRows, papers: paperRows.map((p) => ({ id: p.id, kind: p.kind, number: p.number, issuedAt: p.issuedAt, totalPaise: p.data.totalPaise })),
    /** Money the customer paid that is not marked for refund yet. */
    leftPaise: paid - refundRows.reduce((n, r) => n + r.amountPaise, 0),
  };
}
export type StaffOrder = NonNullable<Awaited<ReturnType<typeof getOrderForStaff>>>;

export async function getPaperForStaff(number: string) {
  return getDb().papers.one({ number });
}

/** Every order of a period, one row for each product, for Excel. */
export async function exportOrders(f: Pick<OrderFilter, "view" | "search" | "from" | "to">, now = new Date()) {
  const db = getDb();
  const found = await db.orders.find(await filterOf(f, now), { sort: { id: 1 }, limit: 50_000 });
  const which = { $in: found.map((o) => o.id) };
  const [items, invoices, phoneOf] = await Promise.all([db.orderItems.find({ orderId: which }, { sort: { id: 1 } }), db.papers.find({ orderId: which, kind: "invoice" }, { pick: ["orderId", "number"] }), phonesOf(found)]);
  const itemsOf = Map.groupBy(items, (i) => i.orderId);
  const invoiceOf = new Map(invoices.map((p) => [p.orderId, p.number]));
  const rows = found.flatMap((order) => (itemsOf.get(order.id) ?? []).map((item) => ({ order, item, phone: phoneOf(order), invoice: invoiceOf.get(order.id) }))).slice(0, 50_000);
  const head = ["Order", "Date", "Status", "Payment", "Customer", "Phone", "City", "State", "Pincode", "SKU", "Product", "Quantity", "Price each", "Warranty each", "Coupon share", "Line total", "Order delivery", "Order total", "Coupon", "Invoice", "Courier", "Tracking number"];
  const rupees = (paise: number) => paise / 100;
  return [
    head,
    ...rows.map(({ order: o, item: i, phone, invoice }) => [
      o.number, new Date(o.createdAt.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16).replace("T", " "), STATUS_TEXT[o.status], o.method === "cod" ? "Cash on delivery" : "Online", o.shipTo.name, phone, o.shipTo.city, o.shipTo.state, o.shipTo.pincode,
      i.sku, i.name, i.quantity, rupees(i.pricePaise), rupees(i.warrantyPaise), rupees(i.couponPaise), rupees((i.pricePaise + i.warrantyPaise) * i.quantity - i.couponPaise), rupees(o.deliveryPaise), rupees(o.totalPaise), o.couponCode ?? "", invoice ?? "", o.courier, o.trackingNumber,
    ]),
  ];
}
