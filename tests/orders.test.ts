import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addItem, applyCoupon, getBadges, setPincode } from "@/server/services/cart";
import { cancelOrder, findUnpaid, getOrder, listOrders, placeOrder, releaseUnpaid, settlePayment, startPayment, trackOrder } from "@/server/services/orders";
import { useTestStore } from "./setup";
import { ADDRESS, buy, cartOf, expectStockAgrees, fill, minutes, newCustomer, NOW, product, setStock, type Shopper } from "./shop";

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();
let sofa: Awaited<ReturnType<typeof product>>;
let desk: typeof sofa;
beforeAll(async () => {
  sofa = await product(store.db, "mira-3-seater-fabric-sofa-in-moss-green");
  desk = await product(store.db, "tez-folding-study-table-in-teak");
});
// Unpaid orders from the test before would give their stock back in the middle of the next one.
beforeEach(() => releaseUnpaid(minutes(1_000_000)));
afterEach(() => expectStockAgrees(store.db));

const stockOf = async (id: number) => (await store.db.products.find({ id }))[0]!.stock;
let ids = 0;
async function pay(who: Shopper, number: string, paid = true, now = NOW) {
  const p = await startPayment({ customerId: who.id, number, gateway: "test", now });
  const message = { ...p, paid, gatewayPaymentId: `test-${++ids}`, now };
  return { result: await settlePayment(message), message };
}

describe("placing an order", () => {
  it("copies the prices, holds the stock and empties the cart", async () => {
    await setStock(store.db, sofa.id, 1, 4);
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[sofa.id, 2, 1], [desk.id]]);
    await applyCoupon(who.owner, "HOME1500", NOW);
    const { number, needsPayment } = await buy(who);
    expect(needsPayment).toBe(true);
    expect(number).toMatch(/^GG[2-9A-HJ-NP-Z]{8}$/);
    const order = (await getOrder(who.id, number))!;
    expect(order).toMatchObject({ status: "awaiting_payment", couponCode: "HOME1500", couponPaise: 150000, itemsPaise: sofa.pricePaise * 2 + desk.pricePaise, deliveryDay: "2026-12-31", shipTo: { city: "Ahmedabad", phone: ADDRESS.phone } });
    expect(order.totalPaise).toBe(order.itemsPaise + order.warrantyPaise + order.deliveryPaise - 150000);
    expect(order.warrantyPaise).toBeGreaterThan(0);
    expect(order).not.toHaveProperty("customerId");
    expect(await stockOf(sofa.id)).toBe(3);
    expect(await stockOf(desk.id)).toBe(4);
    expect((await getBadges(who.owner)).cartCount).toBe(0);
    // A later price change must not touch the old order.
    await store.db.products.update({ id: desk.id }, { pricePaise: 100 });
    expect((await getOrder(who.id, number))!.totalPaise).toBe(order.totalPaise);
    await store.db.products.update({ id: desk.id }, { pricePaise: desk.pricePaise });
  });
  it("sells the last pieces only once", async () => {
    await setStock(store.db, sofa.id, 2, 1);
    const people = await Promise.all(Array.from({ length: 8 }, () => newCustomer()));
    for (const p of people) await fill(p, [[sofa.id]]);
    const results = await Promise.allSettled(people.map((p) => buy(p, { method: "online" })));
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(3);
    for (const r of results) if (r.status === "rejected") expect(String(r.reason)).toMatch(/Sold out/);
    expect(await stockOf(sofa.id)).toBe(0);
  });
  it("makes one order for a double click", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    const seenTotalPaise = (await cartOf(who, ADDRESS.pincode)).totals.totalPaise;
    const clicks = await Promise.all([1, 2, 3].map(() => buy(who, { method: "cod", checkoutKey: "same", seenTotalPaise })));
    expect(new Set(clicks.map((c) => c.number)).size).toBe(1);
    expect(await listOrders(who.id)).toHaveLength(1);
    expect(await stockOf(desk.id)).toBe(4);
  });
  it("asks again when the total is not what the shopper saw", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    await expect(buy(who, { seenTotalPaise: 100 })).rejects.toThrow(/The total is now/);
    expect(await listOrders(who.id)).toHaveLength(0);
    expect(await stockOf(desk.id)).toBe(5);
    expect((await getBadges(who.owner)).cartCount).toBe(1);
  });
  it("refuses an empty cart, a far pincode, someone else's address and large cash orders", async () => {
    await setStock(store.db, sofa.id, 5);
    const [who, other] = [await newCustomer(undefined, { pincode: "744101" }), await newCustomer()];
    await expect(buy(who, { seenTotalPaise: 0 })).rejects.toThrow(/empty/);
    await fill(who, [[sofa.id]]);
    await expect(buy(who)).rejects.toThrow(/do not deliver to 744101/);
    await expect(buy(who, { addressId: other.addressId })).rejects.toThrow(/Choose a delivery address/);
    await fill(other, [[sofa.id]]);
    expect(sofa.pricePaise).toBeGreaterThan(3000000);
    await expect(buy(other, { method: "cod" })).rejects.toThrow(/Cash on delivery is only/);
  });
  it("places a cash order at once", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    const { number, needsPayment } = await buy(who, { method: "cod" });
    expect(needsPayment).toBe(false);
    expect(await getOrder(who.id, number)).toMatchObject({ status: "placed", method: "cod", paidAt: null });
    await expect(startPayment({ customerId: who.id, number, gateway: "test", now: NOW })).rejects.toThrow(/already paid/);
  });
});

describe("paying", () => {
  it("confirms the order once, even when the bank says it twice", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    const { number } = await buy(who);
    const { result, message } = await pay(who, number);
    expect(result).toBe("paid");
    expect(await Promise.all([settlePayment(message), settlePayment(message)])).toEqual(["paid", "paid"]);
    const order = (await getOrder(who.id, number))!;
    expect(order.status).toBe("placed");
    expect(order.events.map((e) => e.status)).toEqual(["awaiting_payment", "placed"]);
    expect(await stockOf(desk.id)).toBe(4);
  });
  it("lets the shopper try again after a failed payment", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    const { number } = await buy(who);
    expect((await pay(who, number, false)).result).toBe("failed");
    expect((await getOrder(who.id, number))!.status).toBe("awaiting_payment");
    expect((await pay(who, number)).result).toBe("paid");
  });
  it("marks a second payment for refund", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    const { number } = await buy(who);
    const [a, b] = [await startPayment({ customerId: who.id, number, gateway: "test", now: NOW }), await startPayment({ customerId: who.id, number, gateway: "test", now: NOW })];
    expect(await settlePayment({ ...a, paid: true, gatewayPaymentId: "two-a", now: NOW })).toBe("paid");
    expect(await settlePayment({ ...b, paid: true, gatewayPaymentId: "two-b", now: NOW })).toBe("refund_due");
  });
  it("refuses a payment with the wrong amount", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    const { number } = await buy(who);
    const p = await startPayment({ customerId: who.id, number, gateway: "test", now: NOW });
    await expect(settlePayment({ ...p, amountPaise: 100, paid: true, gatewayPaymentId: "cheap", now: NOW })).rejects.toThrow(/expected/);
    expect((await getOrder(who.id, number))!.status).toBe("awaiting_payment");
  });
  it("gives stock, cart and coupon back when the time to pay ends", async () => {
    await setStock(store.db, sofa.id, 1, 1);
    const who = await newCustomer();
    await fill(who, [[sofa.id, 2, 1]]);
    await applyCoupon(who.owner, "FREEDEL", NOW);
    const { number } = await buy(who);
    const p = await startPayment({ customerId: who.id, number, gateway: "test", now: NOW });
    expect(await stockOf(sofa.id)).toBe(0);
    await releaseUnpaid(minutes(14));
    expect(await stockOf(sofa.id)).toBe(0);
    await Promise.all([releaseUnpaid(minutes(16)), releaseUnpaid(minutes(16))]);
    expect(await stockOf(sofa.id)).toBe(2);
    expect(await getOrder(who.id, number)).toMatchObject({ status: "cancelled", cancelReason: "The payment was not finished in time" });
    expect(await cartOf(who)).toMatchObject({ lines: [{ productId: sofa.id, quantity: 2, years: 1 }], coupon: { code: "FREEDEL", problem: null } });
    await expect(startPayment({ customerId: who.id, number, gateway: "test", now: minutes(17) })).rejects.toThrow(/time to pay has ended/);
    // The bank tells us about the money too late: it must be refunded, not lost.
    expect(await settlePayment({ ...p, paid: true, gatewayPaymentId: "late", now: minutes(17) })).toBe("refund_due");
    expect((await getOrder(who.id, number))!.refunds).toMatchObject([{ status: "due", amountPaise: p.amountPaise }]);
    expect(await stockOf(sofa.id)).toBe(2);
  });
  it("frees held stock for the next shopper", async () => {
    await setStock(store.db, sofa.id, 1);
    const [a, b] = [await newCustomer(), await newCustomer()];
    await fill(a, [[sofa.id]]);
    await fill(b, [[sofa.id]]);
    await buy(a);
    await expect(buy(b)).rejects.toThrow(/Sold out/);
    const later = minutes(20);
    const { totalPaise } = (await cartOf(b, ADDRESS.pincode, later)).totals;
    expect((await buy(b, { now: later, seenTotalPaise: totalPaise })).needsPayment).toBe(true);
  });
});

describe("cancelling", () => {
  it("returns stock and marks the refund for a paid order", async () => {
    await setStock(store.db, desk.id, 2, 3);
    const who = await newCustomer();
    await fill(who, [[desk.id, 4]]);
    const { number } = await buy(who);
    await pay(who, number);
    expect(await stockOf(desk.id)).toBe(1);
    await Promise.all([1, 2].map(() => cancelOrder({ customerId: who.id, number, reason: "Changed my mind", now: NOW })));
    expect(await stockOf(desk.id)).toBe(5);
    expect((await store.db.inventory.find({ productId: desk.id })).map((s) => s.quantity).sort()).toEqual([2, 3]);
    const order = (await getOrder(who.id, number))!;
    expect(order).toMatchObject({ status: "cancelled", canCancel: false, refunds: [{ status: "due", amountPaise: order.totalPaise }] });
    expect(order.events.filter((e) => e.status === "cancelled")).toHaveLength(1);
    expect((await getBadges(who.owner)).cartCount).toBe(0);
  });
  it("keeps an order that was paid just before the shopper left the payment page", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    const { number } = await buy(who);
    await pay(who, number);
    await cancelOrder({ customerId: who.id, number, reason: "x", onlyUnpaid: true });
    expect((await getOrder(who.id, number))!.status).toBe("placed");
  });
  it("refuses once the order has left, and for someone else's order", async () => {
    await setStock(store.db, desk.id, 5);
    const [who, other] = [await newCustomer(), await newCustomer()];
    await fill(who, [[desk.id]]);
    const { number } = await buy(who, { method: "cod" });
    await expect(cancelOrder({ customerId: other.id, number, reason: "x" })).rejects.toThrow(/could not find/);
    expect(await getOrder(other.id, number)).toBeNull();
    await expect(startPayment({ customerId: other.id, number, gateway: "test" })).rejects.toThrow(/could not find/);
    await store.db.orders.update({ number }, { status: "dispatched" });
    await expect(cancelOrder({ customerId: who.id, number, reason: "x" })).rejects.toThrow(/already left/);
  });
});

describe("coupon limits", () => {
  it("gives the first-order coupon once, and again if that order is cancelled", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    await applyCoupon(who.owner, "WELCOME10", NOW);
    const { number } = await buy(who, { method: "cod" });
    await fill(who, [[desk.id]]);
    await expect(applyCoupon(who.owner, "WELCOME10", NOW)).rejects.toThrow(/first order/);
    await cancelOrder({ customerId: who.id, number, reason: "x", now: NOW });
    await applyCoupon(who.owner, "WELCOME10", NOW);
  });
  it("does not give a guest's first-order coupon to an old customer", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    await buy(who, { method: "cod" });
    await fill(who, [[desk.id]]);
    await store.db.carts.update({ customerId: who.id }, { couponCode: "WELCOME10" });
    expect(await cartOf(who)).toMatchObject({ totals: { couponPaise: 0 }, coupon: { problem: "This coupon is only for a first order." } });
  });
  it("stops at the total limit when many people use it at once", async () => {
    await setStock(store.db, desk.id, 9);
    await store.db.coupons.insert({ code: "TWO", title: "Two only", kind: "flat", value: 10000, minOrderPaise: 20000, totalLimit: 2 });
    const people = await Promise.all(Array.from({ length: 5 }, () => newCustomer()));
    for (const p of people) {
      await fill(p, [[desk.id]]);
      await applyCoupon(p.owner, "TWO", NOW);
    }
    const seenTotalPaise = (await cartOf(people[0]!, ADDRESS.pincode)).totals.totalPaise;
    const results = await Promise.allSettled(people.map((p) => buy(p, { method: "cod", seenTotalPaise })));
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(2);
    for (const r of results) if (r.status === "rejected") expect(String(r.reason)).toMatch(/The total is now/);
  });
});

describe("finding orders", () => {
  it("lists each order with its own products and pictures", async () => {
    await setStock(store.db, sofa.id, 5);
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id, 2]]);
    expect((await cartOf(who)).lines[0]!.image).toContain("/art/desk/");
    await buy(who, { method: "cod" });
    await fill(who, [[sofa.id], [desk.id]]);
    await buy(who, { now: minutes(5) });
    const list = await listOrders(who.id);
    expect(list.map((o) => o.items.map((i) => [i.name, i.quantity]))).toEqual([[[sofa.name, 1], [desk.name, 1]], [[desk.name, 2]]]);
    const pictures = await store.db.productImages.find({ sort: 0 });
    for (const o of list) for (const i of o.items) expect(i.image).toBe(pictures.find((p) => p.productId === (i.name === desk.name ? desk.id : sofa.id))!.url);
  });
  it("tracks with the order number and email, and shows no private details", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    const other = await newCustomer();
    await fill(who, [[desk.id]]);
    const { number } = await buy(who, { method: "cod" });
    const found = (await trackOrder(number, who.email))!;
    expect(found).toMatchObject({ number, status: "placed", city: "Ahmedabad" });
    expect(JSON.stringify(found)).not.toMatch(/Test Road|Asha|98765|@/);
    for (const wrong of [other.email, who.phone, "nobody@example.com", ""]) expect(await trackOrder(number, wrong)).toBeNull();
    expect(await trackOrder("GGNOTREAL2", who.email)).toBeNull();
  });
  it("offers to finish an unpaid order", async () => {
    await setStock(store.db, desk.id, 5);
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    expect(await findUnpaid(who.id)).toBeNull();
    const { number } = await buy(who, { now: new Date() });
    expect(await findUnpaid(who.id)).toMatchObject({ number });
    await addItem(who.owner, { productId: desk.id, years: 0, quantity: 1 });
    await cancelOrder({ customerId: who.id, number, reason: "x" });
    expect(await findUnpaid(who.id)).toBeNull();
    expect((await cartOf(who)).lines).toMatchObject([{ quantity: 1 }]);
    await setPincode(who.owner, "380054");
    await placeOrder({ customerId: who.id, addressId: who.addressId, method: "cod", checkoutKey: "after", seenTotalPaise: (await cartOf(who)).totals.totalPaise });
  });
});
