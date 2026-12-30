import "server-only";
import { getDb } from "@/server/db/client";
import { Problem } from "@/lib/problem";
import type { Staff } from "@/lib/staff";
import { diff, record } from "./activity";

const HOME = "/admin/delivery";

export async function getDelivery(now = new Date()) {
  const db = getDb();
  const [zones, prefixes, days] = await Promise.all([
    db.deliveryZones.find({}, { sort: { id: 1 } }),
    db.deliveryPrefixes.find({}, { sort: { prefix: 1 } }),
    db.holidays.find({ day: { $gte: now.toISOString().slice(0, 10) } }, { sort: { day: 1 } }),
  ]);
  return { zones: zones.map((z) => ({ ...z, prefixes: prefixes.filter((p) => p.zoneId === z.id) })), holidays: days };
}

export async function saveZone(by: Staff, input: { id: number | null; name: string; isServiceable: boolean; transitDays: number; chargePaise: number }) {
  const { id, ...data } = input;
  await getDb().transaction(async (tx) => {
    if (!id) {
      await tx.deliveryZones.insert(data);
      return void (await record(tx, by, { area: "delivery", text: `added the delivery area ${data.name}`, href: HOME }));
    }
    const before = await tx.deliveryZones.lockOne({ id });
    if (!before) throw new Problem("This area was not found.");
    const changes = diff({ name: before.name, isServiceable: before.isServiceable, transitDays: before.transitDays, chargePaise: before.chargePaise }, data);
    if (Object.keys(changes).length === 0) return;
    await tx.deliveryZones.update({ id }, data);
    await record(tx, by, { area: "delivery", text: `changed the delivery area ${data.name}`, href: HOME, changes });
  });
}

export async function deleteZone(by: Staff, id: number) {
  await getDb().transaction(async (tx) => {
    await tx.deliveryZones.lockOne({ id });
    if (await tx.deliveryPrefixes.has({ zoneId: id })) throw new Problem("Move or remove the pincodes of this area first.");
    const [gone] = await tx.deliveryZones.remove({ id });
    if (gone) await record(tx, by, { area: "delivery", text: `deleted the delivery area ${gone.name}`, href: HOME });
  });
}

/** Puts a pincode, or all pincodes that start the same way, in an area. The longest match wins. */
export async function savePrefix(by: Staff, input: { prefix: string; zoneId: number; place: string }) {
  await getDb().transaction(async (tx) => {
    const zone = await tx.deliveryZones.lockOne({ id: input.zoneId });
    if (!zone) throw new Problem("Choose an area.", "zoneId");
    await tx.deliveryPrefixes.put({ prefix: input.prefix }, { zoneId: input.zoneId, place: input.place });
    await record(tx, by, { area: "delivery", text: `put pincodes starting with ${input.prefix}${input.place && ` (${input.place})`} in ${zone.name}`, href: HOME });
  });
}

export async function deletePrefix(by: Staff, prefix: string) {
  await getDb().transaction(async (tx) => {
    const [gone] = await tx.deliveryPrefixes.remove({ prefix });
    if (gone) await record(tx, by, { area: "delivery", text: `removed pincodes starting with ${prefix}`, href: HOME });
  });
}

export async function saveHoliday(by: Staff, input: { day: string; name: string }) {
  await getDb().transaction(async (tx) => {
    await tx.holidays.put({ day: input.day }, { name: input.name });
    await record(tx, by, { area: "delivery", text: `added the holiday ${input.name} on ${input.day}`, href: HOME });
  });
}

export async function deleteHoliday(by: Staff, day: string) {
  await getDb().transaction(async (tx) => {
    const [gone] = await tx.holidays.remove({ day });
    if (gone) await record(tx, by, { area: "delivery", text: `removed the holiday ${gone.name} on ${day}`, href: HOME });
  });
}
