import "server-only";
import type { Tx } from "@/server/db/client";
import type { New } from "@/server/db/schema";
import { Problem } from "@/lib/problem";

export type StockMove = { productId: number; locationId: number; change: number };
export type StockWhy = { reason: New<"stockMovements">["reason"]; orderId?: number; returnId?: number; staffId?: number; note?: string };

/** Locks products so nobody else can change their stock or price until this transaction ends. */
export const lockProducts = (tx: Tx, ids: number[]) => tx.products.lock({ id: { $in: ids } }, { sort: { id: 1 } });

/** Changes the stock at each location, the product's total and the history together. The products must be locked. */
export async function moveStock(tx: Tx, moves: StockMove[], why: StockWhy) {
  const real = moves.filter((m) => m.change !== 0);
  await tx.inventory.updateEach(real.map((m) => ({ where: { productId: m.productId, locationId: m.locationId }, add: { quantity: m.change }, orAdd: true })));
  await tx.products.updateEach(real.map((m) => ({ where: { id: m.productId }, add: { stock: m.change } })));
  await tx.stockMovements.insertMany(real.map((m) => ({ ...m, ...why })));
}

/** Takes pieces from the shelves, one location after the other. The products must be locked. */
export async function takeStock(tx: Tx, lines: { productId: number; name: string; quantity: number }[], why: StockWhy) {
  const wanted = new Map<number, { name: string; quantity: number }>();
  for (const l of lines) wanted.set(l.productId, { name: l.name, quantity: (wanted.get(l.productId)?.quantity ?? 0) + l.quantity });
  const shelves = await tx.inventory.find({ productId: { $in: [...wanted.keys()] } }, { sort: { productId: 1, locationId: 1 } });
  const moves: StockMove[] = [];
  for (const [productId, { name, quantity }] of wanted) {
    let left = quantity;
    for (const shelf of shelves.filter((s) => s.productId === productId && s.quantity > 0)) {
      const take = Math.min(left, shelf.quantity);
      if (take > 0) moves.push({ productId, locationId: shelf.locationId, change: -take });
      left -= take;
    }
    if (left > 0) throw new Problem(`${name} was just sold to someone else. Lower the quantity or remove it.`);
  }
  await moveStock(tx, moves, why);
}
