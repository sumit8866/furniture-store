import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { addItem, applyCoupon, changeLine, findCart, getBadges, getCartPage, getWishlist, removeCoupon, setPincode, setWish, viewCart, type Owner } from "@/server/services/cart";
import { useTestStore } from "./setup";
import { NOW, product, setStock } from "./shop";

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();
const SOFA = "mira-3-seater-fabric-sofa-in-moss-green";
const DESK = "tez-folding-study-table-in-teak";
let sofa: Awaited<ReturnType<typeof product>>;
let desk: typeof sofa;
beforeAll(async () => {
  [sofa, desk] = [await product(store.db, SOFA), await product(store.db, DESK)];
  await setStock(store.db, sofa.id, 20);
  await setStock(store.db, desk.id, 3, 1);
});
let n = 0;
const guest = (): Owner => ({ guest: `cart-${++n}` });
const view = async (owner: Owner, pincode?: string) => viewCart(getDb(), await findCart(getDb(), owner), { now: NOW, pincode });
const quantities = async (owner: Owner) => (await view(owner)).lines.map((l) => [l.productId, l.years, l.quantity]);

describe("cart", () => {
  it("is empty for a new visitor and writes nothing to the database", async () => {
    const before = await store.db.carts.count();
    expect((await getCartPage(null)).view.lines).toEqual([]);
    expect((await getCartPage({ guest: "never-seen" })).view.lines).toEqual([]);
    expect(await getBadges(null)).toEqual({ cartCount: 0, wished: [] });
    expect(await store.db.carts.count()).toBe(before);
  });
  it("adds pieces together and keeps each warranty on its own line", async () => {
    const me = guest();
    await addItem(me, { productId: sofa.id, years: 0, quantity: 1 });
    await addItem(me, { productId: sofa.id, years: 0, quantity: 2 });
    await addItem(me, { productId: sofa.id, years: 2, quantity: 1 });
    expect(await quantities(me)).toEqual([[sofa.id, 0, 3], [sofa.id, 2, 1]]);
  });
  it("does not double the quantity for Buy now", async () => {
    const me = guest();
    await addItem(me, { productId: sofa.id, years: 0, quantity: 2 });
    await addItem(me, { productId: sofa.id, years: 0, quantity: 1, mode: "set" });
    expect(await quantities(me)).toEqual([[sofa.id, 0, 1]]);
  });
  it("never holds more than the stock or ten pieces, across all lines", async () => {
    const me = guest();
    await addItem(me, { productId: desk.id, years: 0, quantity: 3 });
    await expect(addItem(me, { productId: desk.id, years: 1, quantity: 2 })).rejects.toThrow("Only 4 in stock");
    await addItem(me, { productId: sofa.id, years: 0, quantity: 10 });
    await expect(addItem(me, { productId: sofa.id, years: 1, quantity: 1 })).rejects.toThrow("up to 10");
    const taps = await Promise.allSettled(Array.from({ length: 5 }, () => addItem(me, { productId: desk.id, years: 0, quantity: 1 })));
    expect(taps.filter((t) => t.status === "fulfilled").length).toBe(1);
  });
  it("refuses a product that is sold out, hidden or not real, and a warranty that does not exist", async () => {
    const me = guest();
    const none = await store.db.products.one({ stock: 0 });
    await expect(addItem(me, { productId: none!.id, years: 0, quantity: 1 })).rejects.toThrow(/sold out/);
    await expect(addItem(me, { productId: 999999, years: 0, quantity: 1 })).rejects.toThrow(/no longer sold/);
    await expect(addItem(me, { productId: sofa.id, years: 9, quantity: 1 })).rejects.toThrow(/warranty/);
  });
  it("changes quantity and warranty, joins equal lines and removes at zero", async () => {
    const me = guest();
    await addItem(me, { productId: sofa.id, years: 0, quantity: 2 });
    await addItem(me, { productId: sofa.id, years: 1, quantity: 1 });
    await changeLine(me, { productId: sofa.id, years: 0, quantity: 2, toYears: 1 });
    expect(await quantities(me)).toEqual([[sofa.id, 1, 3]]);
    await changeLine(me, { productId: sofa.id, years: 1, quantity: 0, toYears: 1 });
    expect(await quantities(me)).toEqual([]);
    await changeLine(me, { productId: sofa.id, years: 1, quantity: 2, toYears: 1 });
    expect(await quantities(me)).toEqual([]);
  });
  it("uses the price of today and says when the stock got lower", async () => {
    const me = guest();
    await addItem(me, { productId: desk.id, years: 0, quantity: 4 });
    await setStock(store.db, desk.id, 2);
    await store.db.products.update({ id: desk.id }, { pricePaise: desk.pricePaise - 10000 });
    const [line] = (await view(me)).lines;
    expect(line).toMatchObject({ pricePaise: desk.pricePaise - 10000, problem: "Only 2 left. Lower the quantity." });
    await changeLine(me, { productId: desk.id, years: 0, quantity: 3, toYears: 0 });
    await changeLine(me, { productId: desk.id, years: 0, quantity: 2, toYears: 0 });
    expect((await view(me)).lines[0]!.problem).toBeNull();
    await store.db.products.update({ id: desk.id }, { pricePaise: desk.pricePaise });
    await setStock(store.db, desk.id, 3, 1);
  });
  it("shows the delivery date and charge for the pincode", async () => {
    const me = guest();
    await addItem(me, { productId: sofa.id, years: 0, quantity: 1 });
    expect((await view(me)).totals.deliveryPaise).toBeNull();
    await setPincode(me, "395007");
    expect(await view(me)).toMatchObject({ delivery: { status: "ok", place: "Surat" }, totals: { deliveryPaise: 49900, totalPaise: sofa.pricePaise + 49900 } });
    await setPincode(me, "744101");
    expect(await view(me)).toMatchObject({ delivery: { status: "not-served" }, totals: { deliveryPaise: null } });
  });
});

describe("coupons", () => {
  it("takes the coupon off, in any letter case", async () => {
    const me = guest();
    await addItem(me, { productId: sofa.id, years: 0, quantity: 1 });
    await applyCoupon(me, "home500", NOW);
    expect((await view(me)).totals).toMatchObject({ couponPaise: 50000, totalPaise: sofa.pricePaise - 50000 });
    await removeCoupon(me);
    expect((await view(me)).totals.couponPaise).toBe(0);
  });
  it("refuses a wrong code and a cart that is too small", async () => {
    const me = guest();
    await addItem(me, { productId: desk.id, years: 0, quantity: 1 });
    await expect(applyCoupon(me, "NOPE", NOW)).rejects.toThrow(/does not exist/);
    await expect(applyCoupon(me, "HOME4000", NOW)).rejects.toThrow(/more to use this coupon/);
  });
  it("stops counting when the cart gets too small, and says why", async () => {
    const me = guest();
    await addItem(me, { productId: sofa.id, years: 0, quantity: 2 });
    await applyCoupon(me, "HOME4000", NOW);
    expect((await view(me)).totals.couponPaise).toBe(400000);
    await changeLine(me, { productId: sofa.id, years: 0, quantity: 1, toYears: 0 });
    const after = await view(me);
    expect(after.totals.couponPaise).toBe(0);
    expect(after.coupon).toMatchObject({ code: "HOME4000", problem: expect.stringMatching(/more to use/) });
  });
  it("makes delivery free with FREEDEL", async () => {
    const me = guest();
    await addItem(me, { productId: sofa.id, years: 0, quantity: 1 });
    await setPincode(me, "395007");
    await applyCoupon(me, "FREEDEL", NOW);
    expect((await view(me)).totals).toMatchObject({ deliveryPaise: 49900, couponPaise: 49900, totalPaise: sofa.pricePaise });
  });
  it("lists every coupon with the reason it cannot be used", async () => {
    const me = guest();
    await addItem(me, { productId: sofa.id, years: 0, quantity: 1 });
    const { coupons } = await getCartPage(me);
    expect(coupons.map((c) => [c.code, c.problem === null])).toEqual([["WELCOME10", true], ["HOME500", true], ["HOME1500", true], ["HOME4000", false], ["FREEDEL", true]]);
  });
});

describe("wishlist", () => {
  it("saves once, newest first, and removes", async () => {
    const me = guest();
    await setWish(me, sofa.id, true);
    await setWish(me, sofa.id, true);
    await setWish(me, desk.id, true);
    expect((await getWishlist(me)).map((c) => c.id)).toEqual([desk.id, sofa.id]);
    await setWish(me, sofa.id, false);
    expect((await getBadges(me)).wished).toEqual([desk.id]);
    await expect(setWish(me, 999999, true)).rejects.toThrow(/no longer sold/);
  });
});
