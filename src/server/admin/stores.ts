import "server-only";
import { getDb } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { deletePicture, savePicture } from "@/server/storage";
import { Problem } from "@/lib/problem";
import { slugify } from "@/lib/slug";
import type { Staff } from "@/lib/staff";
import { diff, record } from "./activity";
import { needUnused } from "./links";

/* Stores that customers can visit. Warehouses are in the same table, but they are never shown or changed here. */

export type StoreInput = Pick<Row<"locations">, "name" | "address" | "city" | "state" | "pincode" | "hours" | "phone" | "mapUrl" | "about" | "isActive">;
const isStore = (id: number) => ({ id, kind: "store" as const });

export const listStoresForStaff = () => getDb().locations.find({ kind: "store" }, { sort: { sort: 1, id: 1 } });
export const getStoreForStaff = (id: number) => getDb().locations.one(isStore(id));

export async function saveStore(by: Staff, id: number | null, input: StoreInput): Promise<number> {
  return getDb().transaction(async (tx) => {
    if (id) {
      const before = await tx.locations.lockOne(isStore(id));
      if (!before) throw new Problem("This store was deleted.");
      if (before.isActive && !input.isActive) await needUnused(tx, `/stores/${before.slug}`, "store");
      const changes = diff(before as Record<string, unknown>, input);
      if (Object.keys(changes).length === 0) return id;
      await tx.locations.update({ id }, input);
      await record(tx, by, { area: "content", text: `changed the store ${input.name}`, href: `/admin/stores/${id}`, changes });
      return id;
    }
    await tx.hold("page addresses");
    const base = slugify(input.name).slice(0, 60) || "store";
    const slug = (await tx.locations.has({ slug: base })) ? `${base}-${Date.now().toString(36)}` : base;
    const last = await tx.locations.one({ kind: "store" }, { sort: { sort: -1 } });
    const made = await tx.locations.insert({ ...input, kind: "store", slug, sort: (last?.sort ?? -1) + 1 });
    await record(tx, by, { area: "content", text: `added the store ${input.name}`, href: `/admin/stores/${made.id}` });
    return made.id;
  });
}

export async function deleteStore(by: Staff, id: number) {
  const picture = await getDb().transaction(async (tx) => {
    const store = await tx.locations.lockOne(isStore(id));
    if (!store) throw new Problem("This store was already deleted.");
    if (store.isActive) await needUnused(tx, `/stores/${store.slug}`, "store");
    if ((await tx.inventory.has({ locationId: id })) || (await tx.stockMovements.has({ locationId: id }))) throw new Problem("This store has stock or a stock history, so it cannot be deleted. Hide it instead.");
    await tx.locations.remove({ id });
    await record(tx, by, { area: "content", text: `deleted the store ${store.name}`, href: "/admin/stores" });
    return store.imageUrl;
  });
  if (picture) await deletePicture(picture);
}

export async function setStorePicture(by: Staff, id: number, bytes: Uint8Array) {
  const url = await savePicture(bytes);
  try {
    const old = await getDb().transaction(async (tx) => {
      const store = await tx.locations.lockOne(isStore(id));
      if (!store) throw new Problem("This store was deleted.");
      await tx.locations.update({ id }, { imageUrl: url });
      await record(tx, by, { area: "content", text: `changed the picture of the store ${store.name}`, href: `/admin/stores/${id}` });
      return store.imageUrl;
    });
    if (old) await deletePicture(old);
  } catch (error) {
    await deletePicture(url);
    throw error;
  }
}
