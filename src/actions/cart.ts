"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { shop } from "@/config/shop";
import { pincodeField } from "@/lib/forms";
import { Problem } from "@/lib/problem";
import { couponCode } from "@/lib/shop-forms";
import { getOrMakeOwner } from "@/server/session";
import * as cart from "@/server/services/cart";
import type { Owner } from "@/server/services/cart";

/* Anyone can call these with any values, so each one checks its input and works only on the caller's own cart. */

export type ActionResult = { ok: true } | { ok: false; error: string };

const id = z.int().min(1).max(2_147_483_647);
const years = z.int().min(0).max(10);
const line = z.object({ productId: id, years });

/** Checks the input, does the work, shows the new cart, and turns a Problem into a message. */
async function run<T extends z.ZodType>(schema: T, input: unknown, work: (owner: Owner, data: z.infer<T>) => Promise<unknown>): Promise<ActionResult> {
  const checked = schema.safeParse(input);
  if (!checked.success) return { ok: false, error: checked.error.issues[0]?.message ?? "This did not work. Reload the page and try again." };
  try {
    await work(await getOrMakeOwner(), checked.data);
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    refresh();
    return { ok: false, error: error.message };
  }
  refresh();
  return { ok: true };
}

export async function addToCart(input: { productId: number; years: number; quantity: number; mode?: "add" | "set" }) {
  return run(line.extend({ quantity: z.int().min(1).max(shop.maxPerProduct), mode: z.enum(["add", "set"]).optional() }), input, cart.addItem);
}

export async function changeLine(input: { productId: number; years: number; quantity: number; toYears: number }) {
  return run(line.extend({ quantity: z.int().min(0).max(shop.maxPerProduct), toYears: years }), input, cart.changeLine);
}

export async function saveForLater(input: { productId: number; years: number }) {
  return run(line, input, async (owner, { productId, years: from }) => {
    await cart.setWish(owner, productId, true);
    await cart.changeLine(owner, { productId, years: from, quantity: 0, toYears: from });
  });
}

export async function setWish(input: { productId: number; saved: boolean }) {
  return run(z.object({ productId: id, saved: z.boolean() }), input, (owner, d) => cart.setWish(owner, d.productId, d.saved));
}

export async function moveToCart(input: { productId: number }) {
  return run(z.object({ productId: id }), input, async (owner, { productId }) => {
    await cart.addItem(owner, { productId, years: 0, quantity: 1 });
    await cart.setWish(owner, productId, false);
  });
}

export async function setCartPincode(pincode: string) {
  return run(pincodeField, pincode, cart.setPincode);
}

export async function applyCoupon(code: string) {
  return run(couponCode, code, (owner, c) => cart.applyCoupon(owner, c));
}

export async function removeCoupon() {
  return run(z.undefined(), undefined, cart.removeCoupon);
}
