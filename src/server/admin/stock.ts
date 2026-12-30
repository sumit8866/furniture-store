import "server-only";
import { getDb } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { decodeCsv, parseCsv } from "@/lib/csv";
import { Problem } from "@/lib/problem";
import type { Staff } from "@/lib/staff";
import { lockProducts, moveStock, type StockMove } from "@/server/services/stock";
import { record } from "./activity";
import { findProducts, type ProductFilter } from "./products";
import { listLocations } from "./returns";

export const STOCK_TEXT: Record<Row<"stockMovements">["reason"], string> = {
  order: "Ordered", order_cancelled: "Order cancelled", received: "New stock", counted: "Counted", damaged: "Damaged or lost", returned: "Returned by a customer", replacement: "Sent as a replacement",
};

export async function listStock(f: ProductFilter) {
  const [list, places] = await Promise.all([findProducts(f), listLocations()]);
  const shelves = await getDb().inventory.find({ productId: { $in: list.rows.map((r) => r.id) } });
  // Stores without any stock are left out, so the table stays small.
  const used = new Set(await getDb().inventory.distinct("locationId"));
  return { ...list, places: places.filter((p) => p.kind === "warehouse" || used.has(p.id)), rows: list.rows.map((r) => ({ ...r, shelves: Object.fromEntries(shelves.filter((s) => s.productId === r.id).map((s) => [s.locationId, s.quantity])) })) };
}

export type StockChange = { productId: number; locationId: number; reason: "received" | "damaged" | "counted"; quantity: number; /** What the page showed. */ seen: number; note: string };

export async function changeStock(by: Staff, input: StockChange) {
  await getDb().transaction(async (tx) => {
    const [product] = await lockProducts(tx, [input.productId]);
    const place = await tx.locations.lockOne({ id: input.locationId });
    if (!product || !place) throw new Problem("This product or place was not found.");
    const shelf = await tx.inventory.one({ productId: input.productId, locationId: input.locationId });
    const now = shelf?.quantity ?? 0;
    if (input.reason === "counted" && now !== input.seen) throw new Problem(`The stock changed to ${now} while you were counting. Check it and save again.`);
    if (input.reason !== "counted" && input.quantity === 0) throw new Problem("Enter how many pieces.", "quantity");
    const change = input.reason === "counted" ? input.quantity - now : input.reason === "received" ? input.quantity : -input.quantity;
    if (now + change < 0) throw new Problem(`Only ${now} in stock at ${place.name}.`, "quantity");
    if (change === 0) return;
    await moveStock(tx, [{ productId: product.id, locationId: place.id, change }], { reason: input.reason, staffId: by.id, note: input.note });
    await record(tx, by, { area: "stock", text: `changed the stock of ${product.name} at ${place.name} from ${now} to ${now + change}. ${STOCK_TEXT[input.reason]}.`, href: `/admin/stock/${product.id}` });
  });
}

export async function getStockHistory(productId: number) {
  const db = getDb();
  const [product, shelves, places, rows, staff] = await Promise.all([
    db.products.one({ id: productId }, { pick: ["id", "name", "sku", "stock"] }),
    db.inventory.find({ productId }),
    listLocations(),
    db.stockMovements.find({ productId }, { sort: { id: -1 }, limit: 100 }),
    db.staff.find({}, { pick: ["id", "name"] }),
  ]);
  const numbers = new Map((await db.orders.find({ id: { $in: rows.flatMap((m) => m.orderId ?? []) } }, { pick: ["id", "number"] })).map((o) => [o.id, o.number]));
  const moves = rows.map((m) => ({ id: m.id, change: m.change, reason: m.reason, note: m.note, createdAt: m.createdAt, place: places.find((p) => p.id === m.locationId)!.name, order: numbers.get(m.orderId ?? 0) ?? null, by: staff.find((p) => p.id === m.staffId)?.name ?? null }));
  return product ? { ...product, places: places.map((p) => ({ ...p, quantity: shelves.find((s) => s.locationId === p.id)?.quantity ?? 0 })), moves } : null;
}

/* ---------- Stock file ---------- */

export async function exportStock() {
  const db = getDb();
  const [places, rows, shelves] = await Promise.all([listLocations(), db.products.find({}, { sort: { id: 1 }, pick: ["id", "sku", "name"] }), db.inventory.find()]);
  const at = new Map(shelves.map((s) => [`${s.productId}-${s.locationId}`, s.quantity]));
  return [["SKU", "Name", ...places.map((p) => p.name)], ...rows.map((r) => [r.sku, r.name, ...places.map((p) => at.get(`${r.id}-${p.id}`) ?? 0)])];
}

export type FileReport = { added: number; changed: number; same: number; notes: string[]; errors: string[] };
export const emptyReport = (): FileReport => ({ added: 0, changed: 0, same: 0, notes: [], errors: [] });
class DryRun extends Error {}

/** Reads a stock file with counted pieces. Nothing is saved when any row is wrong, or when it is only a check. */
export async function importStock(by: Staff, bytes: Uint8Array, save: boolean): Promise<FileReport> {
  const [head, ...rows] = parseCsv(decodeCsv(bytes));
  let report = emptyReport();
  if (!head || rows.length === 0) throw new Problem("This file has no rows.");
  if (rows.length > 20_000) throw new Problem("Use a file with up to 20,000 rows.");
  const names = head.map((h) => h.toLowerCase());
  const skuAt = names.indexOf("sku");
  const places = (await listLocations()).map((p) => ({ ...p, at: names.indexOf(p.name.toLowerCase()) })).filter((p) => p.at >= 0);
  if (skuAt < 0) throw new Problem("The first row needs a column named SKU.");
  if (places.length === 0) throw new Problem("Name at least one column after a warehouse or store, such as West warehouse.");
  try {
    await getDb().transaction(async (tx) => {
      report = emptyReport(); // The work can start again when somebody else changes the stock at this moment.
      const skus = [...new Set(rows.map((r) => (r[skuAt] ?? "").toUpperCase()))];
      const found = new Map((await tx.products.find({ sku: { $in: skus } }, { pick: ["id", "sku"] })).map((p) => [p.sku, p.id]));
      await lockProducts(tx, [...found.values()]);
      await tx.locations.lock({ id: { $in: places.map((p) => p.id) } });
      const shelves = new Map((await tx.inventory.find({ productId: { $in: [...found.values()] } })).map((s) => [`${s.productId}-${s.locationId}`, s.quantity]));
      const moves: StockMove[] = [];
      const seen = new Set<string>();
      rows.forEach((row, i) => {
        const sku = (row[skuAt] ?? "").toUpperCase();
        const productId = found.get(sku);
        const error = !productId ? `The SKU ${sku || "(empty)"} does not exist.` : seen.has(sku) ? `The SKU ${sku} is in the file twice.` : null;
        if (error) return void report.errors.push(`Row ${i + 2}: ${error}`);
        seen.add(sku);
        let touched = false;
        for (const place of places) {
          const cell = (row[place.at] ?? "").replace(/,/g, "");
          if (cell === "") continue;
          if (!/^\d{1,6}$/.test(cell)) {
            report.errors.push(`Row ${i + 2}: ${place.name} needs a whole number.`);
            continue;
          }
          const change = Number(cell) - (shelves.get(`${productId}-${place.id}`) ?? 0);
          if (change !== 0) {
            moves.push({ productId: productId!, locationId: place.id, change });
            touched = true;
          }
        }
        if (touched) report.changed++;
        else report.same++;
      });
      if (report.errors.length || !save) throw new DryRun();
      await moveStock(tx, moves, { reason: "counted", staffId: by.id, note: "From a file" });
      await record(tx, by, { area: "stock", text: `changed the stock of ${report.changed} products from a file`, href: "/admin/stock" });
    });
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
  }
  return report;
}

/** How many live products are low or sold out, for the start page. */
export async function countStock(lowStock: number) {
  const { products } = getDb();
  const [low, out] = await Promise.all([products.count({ isActive: true, stock: { $gte: 1, $lte: lowStock } }), products.count({ isActive: true, stock: 0 })]);
  return { low, out };
}
