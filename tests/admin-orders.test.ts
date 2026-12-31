import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Staff } from "@/lib/staff";
import * as admin from "@/server/admin/orders";
import * as ret from "@/server/admin/returns";
import { applyCoupon } from "@/server/services/cart";
import { confirmArrival, getOrder, getPaper, releaseUnpaid, settlePayment, startPayment } from "@/server/services/orders";
import { newStaff } from "./staff";
import { useTestStore } from "./setup";
import { buy, expectStockAgrees, fill, minutes, newCustomer, NOW, product, setStock, type Shopper } from "./shop";

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();
let by: Staff;
let sofa: Awaited<ReturnType<typeof product>>;
let desk: typeof sofa;
beforeAll(async () => {
  by = await newStaff();
  sofa = await product(store.db, "mira-3-seater-fabric-sofa-in-moss-green");
  desk = await product(store.db, "tez-folding-study-table-in-teak");
});
beforeEach(async () => {
  await releaseUnpaid(minutes(1_000_000));
  await setStock(store.db, sofa.id, 20);
  await setStock(store.db, desk.id, 20);
});
afterEach(async () => {
  await expectStockAgrees(store.db);
  await expectMoneyAgrees();
});

/** No order may ever give back more than was paid, and credit notes may never be more than the invoice. */
async function expectMoneyAgrees() {
  const [payments, refunds, papers] = await Promise.all([store.db.payments.find(), store.db.refunds.find(), store.db.papers.find()]);
  for (const p of payments) {
    const back = refunds.filter((r) => r.paymentId === p.id).reduce((n, r) => n + r.amountPaise, 0);
    expect(back).toBeLessThanOrEqual(p.status === "paid" ? p.amountPaise : 0);
  }
  for (const invoice of papers.filter((p) => p.kind === "invoice")) {
    const lowered = papers.filter((p) => p.kind === "credit_note" && p.orderId === invoice.orderId).reduce((n, p) => n + p.data.totalPaise, 0);
    expect(lowered).toBeLessThanOrEqual(invoice.data.totalPaise);
  }
  for (const p of papers) {
    expect(p.data.lines.reduce((n, l) => n + l.totalPaise, 0)).toBe(p.data.totalPaise);
    for (const l of p.data.lines) expect(l.taxablePaise + l.cgstPaise + l.sgstPaise + l.igstPaise).toBe(l.totalPaise);
  }
}

const stockOf = async (id: number) => (await store.db.products.find({ id }))[0]!.stock;
const see = async (number: string) => (await admin.getOrderForStaff(number))!;
const shipment = { courier: "Own van", trackingNumber: "T1", trackingUrl: "" };
let paid = 0;

async function order(who: Shopper, items: Parameters<typeof fill>[1], method: "online" | "cod" = "online") {
  await fill(who, items);
  const { number } = await buy(who, { method });
  if (method === "online") await settlePayment({ ...(await startPayment({ customerId: who.id, number, gateway: "test", now: NOW })), paid: true, gatewayPaymentId: `admin-${++paid}`, now: NOW });
  return number;
}
async function moveTo(number: string, to: "confirmed" | "packed" | "dispatched" | "delivered", now = NOW) {
  for (const from of ["placed", "confirmed", "packed", "dispatched"] as const) {
    await admin.moveOrder(by, { number, from, shipment: from === "packed" ? shipment : undefined, now });
    if ((await see(number)).status === to) return;
  }
}

describe("moving an order", () => {
  it("goes step by step, makes the invoice when packed, and takes the cash at the door", async () => {
    const who = await newCustomer();
    const number = await order(who, [[desk.id, 2]], "cod");
    await moveTo(number, "confirmed");
    expect((await see(number)).papers).toEqual([]);
    await moveTo2(number, "confirmed");
    const packed = await see(number);
    expect(packed.status).toBe("packed");
    expect(packed.papers).toMatchObject([{ kind: "invoice", totalPaise: packed.totalPaise }]);
    expect(packed.papers[0]!.number).toMatch(/^GG2627-\d{5}$/);
    expect(packed.payments).toEqual([]);
    await admin.moveOrder(by, { number, from: "packed", shipment, now: NOW });
    await admin.moveOrder(by, { number, from: "dispatched", now: minutes(60) });
    const done = await see(number);
    expect(done).toMatchObject({ status: "delivered", courier: "Own van", deliveredAt: minutes(60), paidAt: minutes(60), leftPaise: done.totalPaise });
    expect(done.payments).toMatchObject([{ gateway: "cash", status: "paid", amountPaise: done.totalPaise }]);
    expect(done.events.map((e) => e.status)).toEqual(["placed", "confirmed", "packed", "dispatched", "delivered"]);
  });
  const moveTo2 = (number: string, from: "confirmed") => admin.moveOrder(by, { number, from, now: NOW });

  it("lets the customer confirm the delivery, and the store then finishes the order", async () => {
    const who = await newCustomer();
    const other = await newCustomer();
    const number = await order(who, [[desk.id]], "cod");
    await expect(confirmArrival({ customerId: who.id, number })).rejects.toThrow("not on the way");
    await moveTo(number, "dispatched");
    await expect(confirmArrival({ customerId: other.id, number })).rejects.toThrow("could not find");
    expect((await see(number)).arrivedAt).toBeNull();

    await Promise.all([1, 2].map(() => confirmArrival({ customerId: who.id, number, now: minutes(30) })));
    const { id, status, arrivedAt, paidAt, events } = await see(number);
    expect({ status, arrivedAt, paidAt, steps: events.length }).toEqual({ status: "dispatched", arrivedAt: minutes(30), paidAt: null, steps: 5 });
    expect((await getOrder(who.id, number))!.arrivedAt).toEqual(minutes(30));
    expect(await admin.findArrived()).toContain(id);
    expect((await admin.findOrders({ view: "dispatched", search: number, from: null, to: null, page: 1 }, NOW)).rows).toMatchObject([{ arrived: true }]);

    // A failed delivery written down later asks the customer again.
    await admin.deliveryFailed(by, { number, problem: "Nobody was home", newDay: null });
    expect((await see(number)).arrivedAt).toBeNull();
    await confirmArrival({ customerId: who.id, number, now: minutes(50) });
    await admin.moveOrder(by, { number, from: "dispatched", now: minutes(60) });
    expect(await see(number)).toMatchObject({ status: "delivered", arrivedAt: minutes(50), deliveredAt: minutes(60), paidAt: minutes(60) });
    expect(await admin.findArrived()).not.toContain(id);
    await confirmArrival({ customerId: who.id, number });
    expect((await see(number)).events).toHaveLength(8);
  });

  it("does not move an order twice when two people press the button", async () => {
    const number = await order(await newCustomer(), [[desk.id]], "cod");
    const tries = await Promise.allSettled([1, 2, 3].map(() => admin.moveOrder(by, { number, from: "placed" })));
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    expect((await see(number)).status).toBe("confirmed");
    await expect(admin.moveOrder(by, { number, from: "packed", shipment })).rejects.toThrow("changed by someone else");
    await expect(admin.moveOrder(by, { number, from: "delivered" })).rejects.toThrow();
  });

  it("never moves an unpaid order", async () => {
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    const { number } = await buy(who);
    await expect(admin.moveOrder(by, { number, from: "placed" })).rejects.toThrow("Waiting for payment");
    await expect(admin.moveOrder(by, { number, from: "awaiting_payment" })).rejects.toThrow();
    expect(await admin.moveMany(by, [number], "placed")).toEqual({ done: 0, failed: [number] });
  });

  it("moves many orders and reports the ones that did not work", async () => {
    const a = await order(await newCustomer(), [[desk.id]], "cod");
    const b = await order(await newCustomer(), [[desk.id]], "cod");
    await admin.moveOrder(by, { number: b, from: "placed" });
    expect(await admin.moveMany(by, [a, b], "placed")).toEqual({ done: 1, failed: [b] });
  });

  it("gives invoices numbers without gaps, also when one fails", async () => {
    const numbers: string[] = [];
    for (let i = 0; i < 3; i++) numbers.push(await order(await newCustomer(), [[desk.id]], "cod"));
    for (const n of numbers) await moveTo(n, "packed");
    await expect(admin.moveOrder(by, { number: numbers[0]!, from: "confirmed" })).rejects.toThrow();
    const last = await order(await newCustomer(), [[desk.id]], "cod");
    await moveTo(last, "packed");
    const all = (await store.db.papers.find({ kind: "invoice" })).map((p) => Number(p.number.slice(-5))).sort((x, y) => x - y);
    expect(all).toEqual(all.map((_, i) => i + 1));
  });

  it("writes down a failed delivery and a new day", async () => {
    const who = await newCustomer();
    const number = await order(who, [[desk.id]], "cod");
    await moveTo(number, "dispatched");
    await admin.deliveryFailed(by, { number, problem: "Nobody was home", newDay: "2027-02-01" });
    expect(await see(number)).toMatchObject({ deliveryTries: 1, deliveryProblem: "Nobody was home", deliveryDay: "2027-02-01", status: "dispatched" });
    expect((await admin.findOrders({ view: "problem", search: number, from: null, to: null, page: 1 }, NOW)).total).toBe(1);
    await admin.moveOrder(by, { number, from: "dispatched" });
    expect((await see(number)).deliveryProblem).toBe("");
  });

  it("corrects the address only before the invoice exists", async () => {
    const number = await order(await newCustomer(), [[desk.id]], "cod");
    const fix = { number, name: "New Name", phone: "9876511111", line1: "9 New Road", line2: "" };
    await admin.changeAddress(by, fix);
    expect((await see(number)).shipTo).toMatchObject({ name: "New Name", line1: "9 New Road", pincode: "380054" });
    await moveTo(number, "packed");
    await expect(admin.changeAddress(by, fix)).rejects.toThrow("cannot change any more");
  });
});

describe("invoices", () => {
  it("adds up with a coupon, extra warranty and paid delivery", async () => {
    const who = await newCustomer(undefined, { state: "Karnataka", city: "Mysuru", pincode: "570001" });
    await fill(who, [[sofa.id, 1, 2], [desk.id, 3]]);
    await applyCoupon(who.owner, "HOME1500", NOW);
    const view = await buyAt(who, "570001");
    await moveTo(view, "packed");
    const o = await see(view);
    expect(o.couponPaise).toBe(150_000);
    expect(o.deliveryPaise).toBeGreaterThan(0);
    const paper = (await getPaper(who.id, view))!;
    expect(paper.data.totalPaise).toBe(o.totalPaise);
    expect(paper.data.lines.map((l) => l.name)).toEqual([sofa.name, desk.name, expect.stringContaining("Extra warranty, 2 years"), "Delivery"]);
    // The seller is in Gujarat, so another state pays IGST only.
    expect(paper.data.lines.every((l) => l.cgstPaise === 0 && l.igstPaise > 0)).toBe(true);
    expect(paper.data.lines.every((l) => l.hsn !== "")).toBe(true);
  });
  const buyAt = async (who: Shopper, pincode: string) => {
    const { cartOf } = await import("./shop");
    const { placeOrder } = await import("@/server/services/orders");
    const cart = await cartOf(who, pincode);
    const { number } = await placeOrder({ customerId: who.id, addressId: who.addressId, method: "online", seenTotalPaise: cart.totals.totalPaise, checkoutKey: `at-${++paid}`, now: NOW });
    await settlePayment({ ...(await startPayment({ customerId: who.id, number, gateway: "test", now: NOW })), paid: true, gatewayPaymentId: `at-${++paid}`, now: NOW });
    return number;
  };
  it("leaves out delivery when a free delivery coupon was used", async () => {
    const who = await newCustomer(undefined, { state: "Karnataka", city: "Mysuru", pincode: "570001" });
    await fill(who, [[sofa.id]]);
    await applyCoupon(who.owner, "FREEDEL", NOW);
    const number = await buyAt(who, "570001");
    await moveTo(number, "packed");
    const paper = (await getPaper(who.id, number))!;
    expect(paper.data.lines.map((l) => l.name)).toEqual([sofa.name]);
    expect(paper.data.totalPaise).toBe(sofa.pricePaise);
  });
  it("uses CGST and SGST in the seller's own state", async () => {
    const who = await newCustomer();
    const number = await order(who, [[desk.id]], "cod");
    await moveTo(number, "packed");
    const [line] = (await getPaper(who.id, number))!.data.lines;
    expect(line!.cgstPaise).toBeGreaterThan(0);
    expect(line!.igstPaise).toBe(0);
  });
  it("shows an invoice only to its own customer", async () => {
    const who = await newCustomer();
    const number = await order(who, [[desk.id]], "cod");
    await moveTo(number, "packed");
    expect(await getPaper((await newCustomer()).id, number)).toBeNull();
  });
});

describe("cancelling and money back", () => {
  it("cancels a packed order: stock, money and invoice all go back", async () => {
    const who = await newCustomer();
    const before = await stockOf(sofa.id);
    const number = await order(who, [[sofa.id, 2]]);
    await moveTo(number, "packed");
    await admin.cancelByStaff(by, { number, reason: "The customer asked to cancel", now: NOW });
    const o = await see(number);
    expect(o).toMatchObject({ status: "cancelled", leftPaise: 0, refunds: [{ status: "due", amountPaise: o.totalPaise }] });
    expect(o.papers.map((p) => [p.kind, p.totalPaise])).toEqual([["invoice", o.totalPaise], ["credit_note", o.totalPaise]]);
    expect(await stockOf(sofa.id)).toBe(before);
    await expect(admin.cancelByStaff(by, { number, reason: "x" })).rejects.toThrow("already cancelled");
  });
  it("cancels an order on the way only when the products are back", async () => {
    const number = await order(await newCustomer(), [[desk.id]], "cod");
    await expect(admin.cancelByStaff(by, { number, reason: "x", cameBack: true })).rejects.toThrow("not on the way");
    await moveTo(number, "dispatched");
    await expect(admin.cancelByStaff(by, { number, reason: "x" })).rejects.toThrow("on the way");
    await admin.cancelByStaff(by, { number, reason: "x", cameBack: true });
    const o = await see(number);
    // Cash was never paid, so nothing goes back. The invoice is still lowered to nothing.
    expect(o).toMatchObject({ status: "cancelled", refunds: [] });
    expect(o.papers).toHaveLength(2);
  });
  it("does not cancel a delivered order", async () => {
    const number = await order(await newCustomer(), [[desk.id]], "cod");
    await moveTo(number, "delivered");
    await expect(admin.cancelByStaff(by, { number, reason: "x" })).rejects.toThrow("Start a return");
  });
  it("gives back part of the money, but never more than was paid", async () => {
    const number = await order(await newCustomer(), [[sofa.id]]);
    const total = (await see(number)).totalPaise;
    await admin.giveBack(by, { number, amountPaise: 50_000, reason: "Small scratch", now: NOW });
    await expect(admin.giveBack(by, { number, amountPaise: total, reason: "x" })).rejects.toThrow("up to");
    // Before the invoice there is no credit note. The invoice then shows the full price, and later refunds lower it.
    expect((await see(number)).papers).toEqual([]);
    await moveTo(number, "packed");
    await admin.giveBack(by, { number, amountPaise: 30_000, reason: "Late", now: NOW });
    await admin.cancelByStaff(by, { number, reason: "x", now: NOW });
    const o = await see(number);
    expect(o.refunds.map((r) => r.amountPaise)).toEqual([50_000, 30_000, total - 80_000]);
    expect(o.papers.filter((p) => p.kind === "credit_note").reduce((n, p) => n + p.totalPaise, 0)).toBe(total);
  });
  it("handles two people giving money back at the same time", async () => {
    const number = await order(await newCustomer(), [[desk.id]]);
    const total = (await see(number)).totalPaise;
    const tries = await Promise.allSettled([1, 2].map(() => admin.giveBack(by, { number, amountPaise: total, reason: "x" })));
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
  });
  it("marks a refund as sent once", async () => {
    const number = await order(await newCustomer(), [[desk.id]]);
    await admin.cancelByStaff(by, { number, reason: "x" });
    const [refund] = (await see(number)).refunds;
    process.env.STORE_TEST_MODE = "0";
    await expect(ret.sendRefund(by, { id: refund!.id, reference: "" })).rejects.toThrow("reference number");
    process.env.STORE_TEST_MODE = "1";
    await ret.sendRefund(by, { id: refund!.id, reference: "UTR123" });
    await expect(ret.sendRefund(by, { id: refund!.id, reference: "UTR124" })).rejects.toThrow("already sent");
    expect((await see(number)).refunds).toMatchObject([{ status: "sent", reference: "UTR123" }]);
    expect((await ret.listRefunds("sent")).some((r) => r.number === number)).toBe(true);
  });
});

describe("returns", () => {
  const ask = (number: string, who: Shopper, items: { itemId: number; quantity: number }[], more = {}) => ret.askReturn({ customerId: who.id }, { number, items, reason: "It arrived damaged", details: "", wants: "refund", now: minutes(60), ...more });

  it("goes from asking to money back, with a credit note for the right product", async () => {
    const who = await newCustomer();
    const number = await order(who, [[sofa.id], [desk.id, 2]]);
    await moveTo(number, "delivered");
    const o = await see(number);
    const item = o.items.find((i) => i.productId === desk.id)!;
    const id = await ask(number, who, [{ itemId: item.id, quantity: 1 }]);
    await expect(ret.receiveReturn(by, { id, backOnSale: false, locationId: null })).rejects.toThrow("changed by someone else");
    await ret.answerReturn(by, { id, accept: true, answer: "" });
    const [place] = await ret.listLocations();
    const before = await stockOf(desk.id);
    await expect(ret.receiveReturn(by, { id, backOnSale: true, locationId: null })).rejects.toThrow("Choose where");
    await ret.receiveReturn(by, { id, backOnSale: true, locationId: place!.id });
    expect(await stockOf(desk.id)).toBe(before + 1);
    const amount = ret.refundFor(o, o.items, [{ itemId: item.id, quantity: 1 }]);
    expect(amount).toBe(desk.pricePaise);
    await ret.finishWithRefund(by, { id, amountPaise: amount, now: NOW });
    const after = await see(number);
    expect(after.returns).toMatchObject([{ status: "closed", outcome: "refund" }]);
    expect(after.refunds).toMatchObject([{ amountPaise: amount, status: "due" }]);
    const credit = (await admin.getPaperForStaff(after.papers[1]!.number))!;
    expect(credit.data).toMatchObject({ totalPaise: amount, against: { number: after.papers[0]!.number }, reason: "Product returned" });
    expect(credit.data.lines.map((l) => [l.name, l.quantity])).toEqual([[desk.name, 1]]);
    expect(after.items.find((i) => i.id === item.id)!.returnable).toBe(1);
  });

  it("shares a coupon, so returning everything gives back exactly what was paid", async () => {
    const who = await newCustomer();
    await fill(who, [[sofa.id], [desk.id, 3]]);
    await applyCoupon(who.owner, "HOME1500", NOW);
    const { number } = await buy(who, { method: "online" });
    await settlePayment({ ...(await startPayment({ customerId: who.id, number, gateway: "test", now: NOW })), paid: true, gatewayPaymentId: `coupon-${++paid}`, now: NOW });
    await moveTo(number, "delivered");
    const o = await see(number);
    const all = o.items.map((i) => ({ itemId: i.id, quantity: i.quantity }));
    expect(ret.refundFor(o, o.items, all)).toBe(o.totalPaise);
    const parts = o.items.map((i) => ret.refundFor({ ...o, deliveryPaise: 0, couponPaise: 0 }, o.items, [{ itemId: i.id, quantity: i.quantity }]));
    expect(parts.reduce((a, b) => a + b, 0)).toBe(o.totalPaise - o.deliveryPaise);
  });

  it("sends a new piece from stock, and says so when there is none", async () => {
    const who = await newCustomer();
    const number = await order(who, [[desk.id, 2]], "cod");
    await moveTo(number, "delivered");
    const id = await ask(number, who, [{ itemId: (await see(number)).items[0]!.id, quantity: 2 }], { wants: "replacement" });
    await ret.answerReturn(by, { id, accept: true, answer: "Pickup on Tuesday" });
    await ret.receiveReturn(by, { id, backOnSale: false, locationId: null });
    await setStock(store.db, desk.id, 1);
    await expect(ret.finishWithReplacement(by, { id, courier: "Own van", trackingNumber: "" })).rejects.toThrow("not in stock");
    await setStock(store.db, desk.id, 5);
    await ret.finishWithReplacement(by, { id, courier: "Own van", trackingNumber: "R1" });
    expect(await stockOf(desk.id)).toBe(3);
    expect((await see(number)).refunds).toEqual([]);
    expect((await getOrder(who.id, number))!.returns).toMatchObject([{ status: "closed", outcome: "replacement", answer: "Pickup on Tuesday", trackingNumber: "R1" }]);
  });

  it("checks who asks, when, and how many", async () => {
    const who = await newCustomer();
    const number = await order(who, [[desk.id, 2]], "cod");
    const item = (await see(number)).items[0]!.id;
    await expect(ask(number, who, [{ itemId: item, quantity: 1 }])).rejects.toThrow("after they are delivered");
    await moveTo(number, "delivered");
    await expect(ask(number, await newCustomer(), [{ itemId: item, quantity: 1 }])).rejects.toThrow("could not find");
    await expect(ask(number, who, [])).rejects.toThrow("at least one");
    await expect(ask(number, who, [{ itemId: item, quantity: 0 }])).rejects.toThrow("at least one");
    await expect(ask(number, who, [{ itemId: item + 9999, quantity: 1 }])).rejects.toThrow("Choose products");
    await expect(ask(number, who, [{ itemId: item, quantity: 3 }])).rejects.toThrow("2 more");
    await expect(ask(number, who, [{ itemId: item, quantity: 1 }], { now: minutes(8 * 24 * 60) })).rejects.toThrow("7 days");
    // Staff may start a late return.
    const late = await ret.askReturn({ staff: by }, { number, items: [{ itemId: item, quantity: 2 }], reason: "x", details: "", wants: "refund", now: minutes(8 * 24 * 60) });
    await expect(ask(number, who, [{ itemId: item, quantity: 1 }])).rejects.toThrow("already asked");
    await expect(ret.answerReturn(by, { id: late, accept: false, answer: "" })).rejects.toThrow("Write the reason");
    await ret.answerReturn(by, { id: late, accept: false, answer: "It was used" });
    // A refused return does not block a new one.
    expect((await see(number)).items[0]!.returnable).toBe(2);
  });

  it("does not let two tabs return the same piece", async () => {
    const who = await newCustomer();
    const number = await order(who, [[desk.id]], "cod");
    await moveTo(number, "delivered");
    const item = (await see(number)).items[0]!.id;
    const tries = await Promise.allSettled([1, 2].map(() => ask(number, who, [{ itemId: item, quantity: 1 }])));
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
  });
});

describe("finding orders", () => {
  it("finds by number, name and phone, and counts every step", async () => {
    const who = await newCustomer(undefined, { name: "Zed 100% Special" });
    const number = await order(who, [[desk.id]], "cod");
    const find = async (search: string, view: admin.OrderView = "all") => (await admin.findOrders({ view, search, from: null, to: null, page: 1 }, NOW)).rows.map((r) => r.number);
    expect(await find(number.toLowerCase())).toEqual([number]);
    expect(await find("100% spec")).toEqual([number]);
    expect(await find(`+91 ${who.phone}`)).toEqual([number]);
    expect(await find("no such order")).toEqual([]);
    expect(await find(number, "delivered")).toEqual([]);
    const counts = await admin.countOrders(NOW);
    for (const view of admin.ORDER_VIEWS) expect((await admin.findOrders({ view, search: "", from: null, to: null, page: 1 }, NOW)).total, view).toBe(counts[view]);
  });
  it("uses Indian days, and writes one row for each product", async () => {
    const number = await order(await newCustomer(), [[desk.id], [sofa.id]]);
    const rows = await admin.exportOrders({ view: "all", search: number, from: "2026-12-28", to: "2026-12-28" }, NOW);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveLength(rows[1]!.length);
    expect(await admin.exportOrders({ view: "all", search: number, from: "2026-12-29", to: null }, NOW)).toHaveLength(1);
  });
  it("writes down who did what", async () => {
    const number = await order(await newCustomer(), [[desk.id]], "cod");
    await admin.moveOrder(by, { number, from: "placed" });
    await admin.addNote(by, { number, text: "Call before 6 pm" });
    const rows = await store.db.activity.find({ href: `/admin/orders/${number}` });
    expect(rows).toMatchObject([{ staffName: by.name, area: "orders" }]);
    expect((await see(number)).notes).toMatchObject([{ text: "Call before 6 pm", staffName: by.name }]);
  });
});
