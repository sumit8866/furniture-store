import "server-only";
import { after } from "next/server";
import { clearOld } from "./services/customers";
import { releaseUnpaid } from "./services/orders";

const state = globalThis as unknown as { housekeeping?: ReturnType<typeof setInterval>; cleanedAt?: number; clearedAt?: number };
const MINUTE = 60_000;

/** At most once a minute: gives back stock from unpaid orders. At most once an hour: clears old login codes, logins and guest carts. */
export async function clean(now = Date.now()) {
  // A little less than a minute, so the clock below never skips a turn.
  if (now - (state.cleanedAt ?? 0) < MINUTE - 1000) return false;
  state.cleanedAt = now;
  try {
    await releaseUnpaid();
    if (now - (state.clearedAt ?? 0) >= 60 * MINUTE) {
      state.clearedAt = now;
      await clearOld();
    }
  } catch (error) {
    console.error("Housekeeping did not finish. It runs again in a minute.", error);
  }
  return true;
}

/** Cleans every minute on a server that is always on. Vercel stops the program between visits, so there only visits do it. */
export function startHousekeeping() {
  if (process.env.VERCEL) return;
  clearInterval(state.housekeeping);
  state.housekeeping = setInterval(() => void clean(), MINUTE);
  state.housekeeping.unref();
}

/** Cleans after a page was sent, so the visitor never waits for it. */
export const cleanOnVisit = () => after(async () => void (await clean()));
