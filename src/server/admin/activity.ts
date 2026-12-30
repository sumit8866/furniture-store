import "server-only";
import { getDb, type Db, type Tx } from "@/server/db/client";
import type { Staff } from "@/lib/staff";

export const AREAS = ["orders", "returns", "refunds", "products", "stock", "offers", "delivery", "customers", "enquiries", "reviews", "content", "staff", "settings"] as const;
export type Area = (typeof AREAS)[number];
type Changes = Record<string, [unknown, unknown]>;

/** Writes down what a staff member did. Called in the same transaction as the change, so one never exists without the other. */
export const record = (db: Db | Tx, by: Staff, entry: { area: Area; text: string; href?: string; changes?: Changes }) => db.activity.insert({ ...entry, staffId: by.id, staffName: by.name });

/** The fields that are different, with the old and the new value. */
export function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>): Changes {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => JSON.stringify(before[key]) !== JSON.stringify(value)).map(([key, value]) => [key, [before[key] ?? null, value ?? null]]));
}

const PAGE = 50;
export async function listActivity(filter: { area?: Area; before?: number }) {
  const rows = await getDb().activity.find({ ...(filter.area && { area: filter.area }), ...(filter.before && { id: { $lt: filter.before } }) }, { sort: { id: -1 }, limit: PAGE + 1 });
  return { rows: rows.slice(0, PAGE), next: rows.length > PAGE ? rows[PAGE - 1]!.id : null };
}
