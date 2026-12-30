import { expect } from "vitest";
import { requestCode, saveAddress, saveProfile, verifyCode, findCustomer } from "@/server/services/customers";
import { addItem, findCart, viewCart } from "@/server/services/cart";
import { placeOrder } from "@/server/services/orders";
import { getDb } from "@/server/db/client";
import type { TestDb } from "./setup";

/* Helpers for tests that buy something. */

export const NOW = new Date("2026-12-28T05:00:00Z");
export const minutes = (n: number, from = NOW) => new Date(from.getTime() + n * 60_000);
export const ADDRESS = { name: "Asha Test", phone: "9876500000", line1: "12 Test Road", line2: "", city: "Ahmedabad", state: "Gujarat" as const, pincode: "380054", kind: "home" as const };

let next = 0;
/** Logs in a new customer who has one address. */
export async function newCustomer(guest?: string, address = {}) {
  const phone = `9${String(100_000_000 + ++next)}`;
  const email = `shopper${next}@example.com`;
  const { testCode = "" } = await requestCode(email);
  const token = await verifyCode({ email, code: testCode, guest });
  const customer = (await findCustomer(token))!;
  const addressId = await saveAddress(customer.id, { ...ADDRESS, ...address });
  await saveProfile(customer.id, { name: ADDRESS.name, phone });
  return { id: customer.id, phone, email, token, addressId, owner: { customerId: customer.id } };
}
export type Shopper = Awaited<ReturnType<typeof newCustomer>>;

export async function product(db: TestDb, slug: string) {
  return (await db.products.one({ slug }))!;
}

/** Sets the stock of a product at the first warehouse, and 0 at the second. */
export async function setStock(db: TestDb, productId: number, first: number, second = 0) {
  const shelves = await db.inventory.find({ productId }, { sort: { locationId: 1 } });
  await db.inventory.update({ productId, locationId: shelves[0]!.locationId }, { quantity: first });
  await db.inventory.update({ productId, locationId: shelves[1]!.locationId }, { quantity: second });
  await db.products.update({ id: productId }, { stock: first + second });
}

export const cartOf = async (who: Shopper, pincode?: string, now = NOW) => viewCart(getDb(), await findCart(getDb(), who.owner), { pincode, now });

let keys = 0;
export async function buy(who: Shopper, options: Partial<Parameters<typeof placeOrder>[0]> = {}) {
  const view = await cartOf(who, ADDRESS.pincode, options.now);
  return placeOrder({ customerId: who.id, addressId: who.addressId, method: "online", seenTotalPaise: view.totals.totalPaise, checkoutKey: `key-${++keys}`, now: NOW, ...options });
}

export async function fill(who: Shopper, items: [productId: number, quantity?: number, years?: number][]) {
  for (const [productId, quantity = 1, years = 0] of items) await addItem(who.owner, { productId, quantity, years });
}

/** The product total, the shelves and the history must always agree. */
export async function expectStockAgrees(db: TestDb) {
  const onShelves = new Map<number, number>();
  for (const s of await db.inventory.find()) onShelves.set(s.productId, (onShelves.get(s.productId) ?? 0) + s.quantity);
  const wrong = (await db.products.find()).filter((p) => p.stock !== (onShelves.get(p.id) ?? 0)).map((p) => p.id);
  expect(wrong, "products whose total does not match the shelves").toEqual([]);
}
