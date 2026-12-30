import "server-only";
import { getDb, type Db, type Tx } from "@/server/db/client";
import { deliveryDay, formatDay } from "@/lib/delivery";
import { isSlug } from "@/lib/slug";
import type { DeliveryResult } from "@/lib/types";

/** Finds the delivery date and the charge for one order. The slowest product decides the packing days. */
export async function quoteDelivery(db: Db | Tx, input: { pincode: string; packDays: number; now?: Date }): Promise<DeliveryResult> {
  const prefixes = Array.from({ length: 6 }, (_, i) => input.pincode.slice(0, i + 1));
  const found = (await db.deliveryPrefixes.find({ prefix: { $in: prefixes } })).sort((a, b) => b.prefix.length - a.prefix.length)[0];
  const zone = found && (await db.deliveryZones.one({ id: found.zoneId }));
  if (!found || !zone?.isServiceable) return { status: "not-served", pincode: input.pincode, place: found?.place ?? "" };
  const days = await db.holidays.find();
  const day = deliveryDay({ now: input.now ?? new Date(), packDays: input.packDays, transitDays: zone.transitDays, holidays: new Set(days.map((d) => d.day)) });
  return { status: "ok", pincode: input.pincode, place: found.place, day, label: formatDay(day), chargePaise: zone.chargePaise };
}

/** The same for one product. Returns null when the product does not exist. */
export async function checkDelivery(input: { pincode: string; slug: string; now?: Date }): Promise<DeliveryResult | null> {
  if (!isSlug(input.slug)) return null;
  const db = getDb();
  const product = await db.products.one({ slug: input.slug }, { pick: ["packDays"] });
  return product ? quoteDelivery(db, { pincode: input.pincode, packDays: product.packDays, now: input.now }) : null;
}
