import { describe, expect, it } from "vitest";
import { isDuplicate, prepareStore } from "@/server/db/store";
import { cartOf, fill, newCustomer, product, setStock, buy } from "./shop";
import { useTestStore } from "./setup";

/* The rules of the database itself. They hold even when a page or a service has a mistake. */

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();
const DESK = "tez-folding-study-table-in-teak";
const refused = /failed validation/;

describe("rules of the collections", () => {
  it("refuses wrong prices, stock below zero and unknown fields", async () => {
    const { db } = store;
    const desk = await product(db, DESK);
    const id = { id: desk.id };
    await expect(db.products.update(id, { pricePaise: 0 })).rejects.toThrow(refused);
    await expect(db.products.update(id, { pricePaise: desk.mrpPaise + 1 })).rejects.toThrow(refused);
    await expect(db.products.update(id, { stock: -1 })).rejects.toThrow(refused);
    await expect(db.inventory.update({ productId: desk.id }, {}, { quantity: -1000 })).rejects.toThrow(refused);
    await expect(db.products.update(id, { name: null as never })).rejects.toThrow(refused);
    await expect(db.mongo.collection("products").updateOne(id, { $set: { surprise: 1 } })).rejects.toThrow(refused);
    expect(await product(db, DESK)).toEqual(desk);
  });
  it("refuses an order whose sums are wrong, a rating of 6 and a cart of nobody", async () => {
    const { db } = store;
    const who = await newCustomer();
    await setStock(db, (await product(db, DESK)).id, 5);
    await fill(who, [[(await product(db, DESK)).id]]);
    const { number } = await buy(who, { method: "cod" });
    await expect(db.orders.update({ number }, {}, { totalPaise: 1 })).rejects.toThrow(refused);
    await expect(db.orders.update({ number }, { status: "lost" as never })).rejects.toThrow(refused);
    await expect(db.reviews.update({ id: 1 }, { rating: 6 })).rejects.toThrow(refused);
    await expect(db.carts.insert({})).rejects.toThrow(refused);
    await expect(db.coupons.insert({ code: "low", title: "x", kind: "delivery" })).rejects.toThrow(refused);
    await expect(db.coupons.insert({ code: "BIG", title: "x", kind: "percent", value: 95 })).rejects.toThrow(refused);
  });
  it("keeps unique values unique, but allows many empty ones", async () => {
    const { db } = store;
    await db.customers.insertMany([{}, {}]);
    await db.customers.insert({ email: "twice@example.com" });
    expect(isDuplicate(await db.customers.insert({ email: "twice@example.com" }).catch((e: unknown) => e))).toBe(true);
    await db.carts.insertMany([{ guestHash: "a" }, { guestHash: "b" }]);
    expect(isDuplicate(await db.carts.insert({ guestHash: "a" }).catch((e: unknown) => e))).toBe(true);
  });
  it("can be prepared again without losing anything", async () => {
    const before = await store.db.products.count();
    await prepareStore(store.db);
    expect(await store.db.products.count()).toBe(before);
  });
});

describe("deleting", () => {
  it("removes what belongs to a row, empties links to it, and refuses while it is needed", async () => {
    const { db } = store;
    const who = await newCustomer();
    const desk = await product(db, DESK);
    await fill(who, [[desk.id]]);
    const cart = (await db.carts.one({ customerId: who.id }))!;
    await db.carts.remove({ id: cart.id });
    expect(await db.cartItems.count({ cartId: cart.id })).toBe(0);

    const collection = (await db.collections.one({ slug: "best-sellers" }))!;
    const post = await db.posts.insert({ slug: "linked", title: "x", day: "2026-01-01", collectionId: collection.id });
    await db.collections.remove({ id: collection.id });
    expect((await db.posts.one({ id: post.id }))!.collectionId).toBeNull();
    expect(await db.collectionProducts.count({ collectionId: collection.id })).toBe(0);

    await expect(db.brands.remove({ id: desk.brandId })).rejects.toThrow("still uses it");
    expect(await db.brands.has({ id: desk.brandId })).toBe(true);
  });
});

describe("transactions", () => {
  it("save everything or nothing", async () => {
    const { db } = store;
    const before = await db.brands.count();
    await expect(db.transaction(async (tx) => {
      await tx.brands.insert({ slug: "half", name: "Half" });
      expect(await tx.brands.count()).toBe(before + 1);
      throw new Error("stop");
    })).rejects.toThrow("stop");
    expect(await db.brands.count()).toBe(before);
  });
  it("never lose a change when many people change one row together", async () => {
    const { db } = store;
    const { id } = await db.pageBlocks.insert({ page: "count", type: "x", data: { n: 0 } });
    await Promise.all(Array.from({ length: 12 }, () => db.transaction(async (tx) => {
      const row = (await tx.pageBlocks.lockOne({ id }))!;
      await tx.pageBlocks.update({ id }, { data: { n: (row.data.n as number) + 1 } });
    })));
    expect((await db.pageBlocks.one({ id }))!.data).toEqual({ n: 12 });
  });
  it("let only one at a time hold a name, also the first time", async () => {
    const { db } = store;
    await Promise.all(Array.from({ length: 6 }, () => db.transaction(async (tx) => {
      await tx.hold("one door");
      const sort = await tx.helpTopics.count({ title: "Door" });
      await tx.helpTopics.insert({ slug: `door-${sort}`, title: "Door", sort });
    })));
    expect((await db.helpTopics.find({ title: "Door" }, { sort: { sort: 1 } })).map((t) => t.sort)).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it("answer questions that are asked together", async () => {
    await store.db.transaction(async (tx) => {
      const counts = await Promise.all([tx.products.count(), tx.brands.count(), tx.categories.count(), tx.reviews.count()]);
      for (const n of counts) expect(n).toBeGreaterThan(0);
    });
  });
  it("give every new row its own number", async () => {
    const made = (await Promise.all(Array.from({ length: 10 }, (_, i) => store.db.helpTopics.insertMany([{ slug: `a${i}`, title: "n" }, { slug: `b${i}`, title: "n" }])))).flat();
    expect(new Set(made.map((m) => m.id)).size).toBe(20);
  });
});

it("a cart skips a product that was deleted a moment ago", async () => {
  const who = await newCustomer();
  await store.db.cartItems.insert({ cartId: (await store.db.carts.insert({ customerId: who.id })).id, productId: 999_999, quantity: 1 });
  expect((await cartOf(who)).lines).toEqual([]);
});
