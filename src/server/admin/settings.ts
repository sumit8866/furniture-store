import "server-only";
import { getDb } from "@/server/db/client";
import type { Staff } from "@/lib/staff";
import { getSettings, putSettings, type StoreSettings } from "@/server/services/settings";
import { diff, record } from "./activity";

export async function saveSettings(by: Staff, after: StoreSettings) {
  await getDb().transaction(async (tx) => {
    await tx.hold("store settings");
    const { seller, ...before } = await getSettings(tx);
    const { seller: newSeller, ...rest } = after;
    const changes = { ...diff(before, rest), ...diff(seller, newSeller) };
    if (Object.keys(changes).length === 0) return;
    await putSettings(tx, after);
    await record(tx, by, { area: "settings", text: "changed the store settings", href: "/admin/settings", changes });
  });
}
