import "server-only";
import { z } from "zod";
import { getDb, type Db, type Tx } from "@/server/db/client";

/** The choices an owner can change in the admin, with the values used until then. */
const storeSettings = z.object({
  seller: z
    .object({ name: z.string(), address: z.string(), state: z.string(), gstin: z.string(), phone: z.string(), email: z.string() })
    .default({ name: "Ghar & Grain (sample seller)", address: "Sample address, Ahmedabad 380054", state: "Gujarat", gstin: "", phone: "", email: "" }),
  payOnline: z.boolean().default(true),
  payCash: z.boolean().default(true),
  /** Cash on delivery is offered up to this order total. */
  cashLimitPaise: z.number().int().min(0).default(30_000_00),
  /** Products with this many pieces or fewer are shown as low in the admin. */
  lowStock: z.number().int().min(0).default(3),
  /** A return can be asked for within this many days of delivery. */
  returnDays: z.number().int().min(0).default(7),
});
export type StoreSettings = z.infer<typeof storeSettings>;

export async function getSettings(db: Db | Tx = getDb()): Promise<StoreSettings> {
  const row = await db.settings.one({ key: "store" });
  return storeSettings.parse(row?.value ?? {});
}

export const putSettings = (db: Db | Tx, value: StoreSettings) => db.settings.put({ key: "store" }, { value });
