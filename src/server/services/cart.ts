import "server-only";
import { getDb, type Db, type Tx } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { hash } from "@/server/secrets";
import { shop } from "@/config/shop";
import { addUp, couponProblem, type Totals } from "@/lib/pricing";
import { Problem } from "@/lib/problem";
import type { DeliveryResult } from "@/lib/types";
import { quoteDelivery } from "./delivery";
import { cardsById } from "./listing";

/** A logged-in customer, or the secret key in a guest's cookie. */
export type Owner = { customerId: number } | { guest: string };
export type Cart = Row<"carts">;
type Coupon = Row<"coupons">;

export type CartLine = {
  productId: number;
  slug: string;
  name: string;
  sku: string;
  image: string;
  pricePaise: number;
  mrpPaise: number;
  stock: number;
  packDays: number;
  hsn: string;
  gstPercent: number;
  quantity: number;
  years: number;
  warrantyPaise: number;
  plans: { years: number; pricePaise: number }[];
  /** Must be fixed before checkout. */
  problem: string | null;
};

export type CartView = {
  lines: CartLine[];
  pincode: string | null;
  delivery: DeliveryResult | null;
  /** The chosen coupon. When problem is set, it is not taken off the total. */
  coupon: { code: string; title: string; kind: Coupon["kind"]; problem: string | null } | null;
  totals: Totals;
};

const ownedBy = (owner: Owner) => ("customerId" in owner ? { customerId: owner.customerId } : { guestHash: hash(owner.guest) });

export const findCart = (db: Db | Tx, owner: Owner): Promise<Cart | null> => db.carts.one(ownedBy(owner));

/** Finds the cart, or makes one, and locks it so two changes at the same moment cannot mix. */
export async function lockCart(tx: Tx, owner: Owner): Promise<Cart> {
  return (await tx.carts.updateOne(ownedBy(owner), { updatedAt: new Date() })) ?? tx.carts.insert(ownedBy(owner));
}

const change = <T>(owner: Owner, work: (tx: Tx, cart: Cart) => Promise<T>) => getDb().transaction(async (tx) => work(tx, await lockCart(tx, owner)));
const isLine = (cartId: number, productId: number, years: number) => ({ cartId, productId, years });

/** Makes sure the cart can hold this many pieces of the product with this warranty. */
async function checkRoom(tx: Tx, cart: Cart, input: { productId: number; years: number; quantity: number }) {
  const product = await tx.products.one({ id: input.productId }, { pick: ["stock", "isActive", "pricePaise"] });
  if (!product?.isActive) throw new Problem("This product is no longer sold.");
  if (product.stock === 0) throw new Problem("This product is sold out.");
  if (input.years > 0) {
    if (!(await tx.warrantyPlans.has({ years: input.years, minPaise: { $lte: product.pricePaise }, maxPaise: { $gt: product.pricePaise } }))) throw new Problem("This extra warranty is not offered for this product.");
  }
  const lines = await tx.cartItems.find({ cartId: cart.id });
  const others = lines.filter((l) => l.productId === input.productId && l.years !== input.years).reduce((n, l) => n + l.quantity, 0);
  if (others + input.quantity > product.stock) throw new Problem(`Only ${product.stock} in stock, so your cart cannot hold more.`);
  if (others + input.quantity > shop.maxPerProduct) throw new Problem(`You can order up to ${shop.maxPerProduct} pieces of one product.`);
  if (lines.length >= shop.maxCartLines && !lines.some((l) => l.productId === input.productId && l.years === input.years)) throw new Problem("Your cart is full. Remove a product first.");
}

const putLine = (tx: Tx, cartId: number, { productId, years, quantity }: { productId: number; years: number; quantity: number }) => tx.cartItems.put(isLine(cartId, productId, years), { quantity });

/** "add" puts more pieces in the cart. "set" is for Buy now, which must not double what is already there. */
export function addItem(owner: Owner, input: { productId: number; years: number; quantity: number; mode?: "add" | "set" }) {
  return change(owner, async (tx, cart) => {
    const { productId, years } = input;
    const mine = await tx.cartItems.one(isLine(cart.id, productId, years));
    const quantity = input.quantity + (input.mode === "set" ? 0 : (mine?.quantity ?? 0));
    await checkRoom(tx, cart, { productId, years, quantity });
    await putLine(tx, cart.id, { productId, years, quantity });
  });
}

/** Changes the quantity or the warranty of a line. Quantity 0 removes it. */
export function changeLine(owner: Owner, input: { productId: number; years: number; quantity: number; toYears: number }) {
  return change(owner, async (tx, cart) => {
    const { productId, years, toYears } = input;
    const mine = await tx.cartItems.one(isLine(cart.id, productId, years));
    if (!mine) return;
    if (input.quantity === 0) return void (await tx.cartItems.remove(isLine(cart.id, productId, years)));
    let quantity = input.quantity;
    if (toYears !== years) {
      const target = await tx.cartItems.one(isLine(cart.id, productId, toYears));
      quantity += target?.quantity ?? 0;
      await tx.cartItems.remove(isLine(cart.id, productId, years));
    }
    // Lowering the quantity is always allowed, even while the product has less stock than the cart.
    if (toYears !== years || quantity > mine.quantity) await checkRoom(tx, cart, { productId, years: toYears, quantity });
    await putLine(tx, cart.id, { productId, years: toYears, quantity });
  });
}

export function setWish(owner: Owner, productId: number, saved: boolean) {
  return change(owner, async (tx, cart) => {
    if (!saved) return void (await tx.wishlistItems.remove({ cartId: cart.id, productId }));
    if (!(await tx.products.has({ id: productId, isActive: true }))) throw new Problem("This product is no longer sold.");
    if ((await tx.wishlistItems.count({ cartId: cart.id })) >= 200) throw new Problem("Your wishlist is full. Remove a product first.");
    await tx.wishlistItems.put({ cartId: cart.id, productId }, {});
  });
}

export const setPincode = (owner: Owner, pincode: string) => change(owner, (tx, cart) => tx.carts.update({ id: cart.id }, { pincode }));

/* ---------- Coupons ---------- */

/** Limits that depend on who is buying. Guests are checked again after they log in. */
async function limitProblem(db: Db | Tx, coupon: Coupon, customerId: number | null): Promise<string | null> {
  if (coupon.totalLimit !== null && (await db.couponUses.count({ couponId: coupon.id })) >= coupon.totalLimit) return "This coupon has been used up.";
  if (customerId === null) return null;
  if (coupon.perCustomerLimit !== null && (await db.couponUses.count({ couponId: coupon.id, customerId })) >= coupon.perCustomerLimit) return "You have already used this coupon.";
  if (coupon.firstOrderOnly && (await db.orders.has({ customerId, status: { $ne: "cancelled" } }))) return "This coupon is only for a first order.";
  return null;
}

export function applyCoupon(owner: Owner, typed: string, now = new Date()) {
  return change(owner, async (tx, cart) => {
    const coupon = await tx.coupons.one({ code: typed.toUpperCase() });
    if (!coupon?.isActive) throw new Problem("This coupon code does not exist. Check the spelling.");
    const lines = await loadLines(tx, cart.id, false);
    const problem = couponProblem(coupon, addUp(lines, null, null).itemsPaise, now) ?? (await limitProblem(tx, coupon, cart.customerId));
    if (problem) throw new Problem(problem);
    await tx.carts.update({ id: cart.id }, { couponCode: coupon.code });
  });
}

export const removeCoupon = (owner: Owner) => change(owner, (tx, cart) => tx.carts.update({ id: cart.id }, { couponCode: null }));

/** Coupons that are on, have started and have not ended. */
export const runningCoupons = (now: Date) => ({ isActive: true, $and: [{ $or: [{ endsAt: null }, { endsAt: { $gt: now } }] }, { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] }] });

/** Every running coupon, with the reason when this cart cannot use it. */
export async function listCoupons(cart: Cart | null, itemsPaise: number, now = new Date()) {
  const db = getDb();
  const running = await db.coupons.find(runningCoupons(now), { sort: { sort: 1, id: 1 } });
  return Promise.all(running.map(async (c) => ({ code: c.code, title: c.title, problem: couponProblem(c, itemsPaise, now) ?? (await limitProblem(db, c, cart?.customerId ?? null)) })));
}

/* ---------- Reading the cart ---------- */

async function loadLines(db: Db | Tx, cartId: number, lock: boolean): Promise<CartLine[]> {
  const items = await db.cartItems.find({ cartId }, { sort: { addedAt: 1, productId: 1, years: 1 } });
  if (items.length === 0) return [];
  const these = { id: { $in: items.map((i) => i.productId) } };
  const found = lock ? await db.products.lock(these) : await db.products.find(these);
  const images = await db.productImages.find({ productId: these.id }, { sort: { sort: 1 }, pick: ["productId", "url"] });
  const rows = new Map(found.map((p) => [p.id, { slug: p.slug, name: p.name, sku: p.sku, pricePaise: p.pricePaise, mrpPaise: p.mrpPaise, stock: p.stock, packDays: p.packDays, hsn: p.hsn, gstPercent: p.gstPercent, isActive: p.isActive, image: images.find((i) => i.productId === p.id)?.url ?? "" }]));
  const allPlans = await db.warrantyPlans.find({}, { sort: { years: 1 } });

  return items.flatMap(({ productId, years, quantity }) => {
    const row = rows.get(productId);
    // Deleted at the very moment it went into the cart.
    if (!row) return [];
    const { isActive, ...product } = row;
    const plans = allPlans.filter((p) => p.minPaise <= product.pricePaise && p.maxPaise > product.pricePaise).map((p) => ({ years: p.years, pricePaise: p.pricePaise }));
    const plan = plans.find((p) => p.years === years);
    const wanted = items.filter((i) => i.productId === productId).reduce((n, i) => n + i.quantity, 0);
    const problem = !isActive
      ? "This product is no longer sold. Remove it to continue."
      : product.stock === 0
        ? "Sold out. Remove it or save it to your wishlist."
        : wanted > product.stock
          ? `Only ${product.stock} left. Lower the quantity.`
          : wanted > shop.maxPerProduct
            ? `You can order up to ${shop.maxPerProduct} pieces. Lower the quantity.`
            : years > 0 && !plan
              ? "This extra warranty has ended. Choose again."
              : null;
    return { ...product, productId, years, quantity, plans, warrantyPaise: plan?.pricePaise ?? 0, problem };
  });
}

/** Works out everything the cart, the checkout and a new order show. With lock, prices and stock cannot change until the transaction ends. */
export async function viewCart(db: Db | Tx, cart: Cart | null, options: { pincode?: string; now?: Date; lock?: boolean } = {}): Promise<CartView> {
  const now = options.now ?? new Date();
  const lines = cart ? await loadLines(db, cart.id, options.lock ?? false) : [];
  const pincode = options.pincode ?? cart?.pincode ?? null;
  const delivery = pincode && lines.length ? await quoteDelivery(db, { pincode, packDays: Math.max(...lines.map((l) => l.packDays)), now }) : null;
  const deliveryPaise = delivery?.status === "ok" ? delivery.chargePaise : null;
  const plain = addUp(lines, null, deliveryPaise);

  let coupon: Coupon | null = null;
  let problem: string | null = null;
  if (cart?.couponCode && lines.length) {
    coupon = await (options.lock ? db.coupons.lockOne({ code: cart.couponCode }) : db.coupons.one({ code: cart.couponCode }));
    if (coupon) problem = couponProblem(coupon, plain.itemsPaise, now) ?? (await limitProblem(db, coupon, cart.customerId));
  }
  return {
    lines,
    pincode,
    delivery,
    coupon: coupon && { code: coupon.code, title: coupon.title, kind: coupon.kind, problem },
    totals: coupon && !problem ? addUp(lines, coupon, deliveryPaise) : plain,
  };
}

export async function getCartPage(owner: Owner | null) {
  const db = getDb();
  const cart = owner && (await findCart(db, owner));
  const view = await viewCart(db, cart);
  return { view, coupons: view.lines.length ? await listCoupons(cart, view.totals.itemsPaise) : [] };
}

export async function getWishlist(owner: Owner | null) {
  const cart = owner && (await findCart(getDb(), owner));
  if (!cart) return [];
  const saved = await getDb().wishlistItems.find({ cartId: cart.id }, { sort: { addedAt: -1, productId: -1 } });
  return cardsById(saved.map((s) => s.productId));
}

/** The small numbers in the header, and which hearts are filled. */
export async function getBadges(owner: Owner | null): Promise<{ cartCount: number; wished: number[] }> {
  const db = getDb();
  const cart = owner && (await findCart(db, owner));
  if (!cart) return { cartCount: 0, wished: [] };
  const [items, wished] = await Promise.all([db.cartItems.find({ cartId: cart.id }, { pick: ["quantity"] }), db.wishlistItems.distinct("productId", { cartId: cart.id })]);
  return { cartCount: items.reduce((n, i) => n + i.quantity, 0), wished: await db.products.distinct("id", { id: { $in: wished }, isActive: true }) };
}

/** Joins what a guest chose with the customer's own cart. For the same product, the higher quantity stays. */
export async function mergeGuestCart(tx: Tx, guest: string, customerId: number) {
  const from = await tx.carts.lockOne({ guestHash: hash(guest) });
  if (!from) return;
  const mine = await tx.carts.lockOne({ customerId });
  if (!mine) return void (await tx.carts.update({ id: from.id }, { customerId, guestHash: null }));
  await putBack(tx, mine.id, await tx.cartItems.find({ cartId: from.id }));
  for (const { productId, addedAt } of await tx.wishlistItems.find({ cartId: from.id })) if (!(await tx.wishlistItems.has({ cartId: mine.id, productId }))) await tx.wishlistItems.insert({ cartId: mine.id, productId, addedAt });
  await tx.carts.update({ id: mine.id }, { pincode: from.pincode ?? mine.pincode, couponCode: from.couponCode ?? mine.couponCode, updatedAt: new Date() });
  await tx.carts.remove({ id: from.id });
}

/** Adds lines to a cart without lowering what is already there. */
export async function putBack(tx: Tx, cartId: number, items: { productId: number; years: number; quantity: number }[]) {
  const now = new Date();
  const there = await tx.cartItems.find({ cartId });
  const merged = new Map<string, { productId: number; years: number; quantity: number }>();
  for (const { productId, years, quantity } of [...there, ...items]) {
    const key = `${productId}-${years}`;
    merged.set(key, { productId, years, quantity: Math.max(quantity, merged.get(key)?.quantity ?? 0) });
  }
  for (const { productId, years, quantity } of merged.values()) {
    const old = there.find((l) => l.productId === productId && l.years === years);
    if (!old) await tx.cartItems.insert({ cartId, productId, years, quantity, addedAt: now });
    else if (old.quantity !== quantity) await tx.cartItems.update(isLine(cartId, productId, years), { quantity });
  }
}
