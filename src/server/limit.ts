import "server-only";
import { headers } from "next/headers";
import { shop } from "@/config/shop";

type Tries = Map<string, { count: number; until: number }>;
const state = globalThis as unknown as { tries?: Tries };
const MOST = 20_000;

/** Counts one try. True when this key had more than "most" tries in the time. */
export function countTry(key: string, { most, minutes }: { most: number; minutes: number }, now = Date.now(), tries: Tries = (state.tries ??= new Map())) {
  const found = tries.get(key);
  if (found && found.until > now) return ++found.count > most;
  // Old ones go first. The list never grows without end, even in an attack.
  if (tries.size >= MOST) for (const [old, { until }] of tries) if (until <= now || tries.size >= MOST) tries.delete(old);
  tries.delete(key);
  tries.set(key, { count: 1, until: now + minutes * 60_000 });
  return false;
}

/** The part of the address that belongs to one connection. IPv6 gives each home many addresses with the same start. */
export function connectionOf(forwarded: string | null) {
  // The last address was added by our own server. Earlier ones are written by the visitor and can be false.
  const address = forwarded?.split(",").at(-1)?.trim().replace(/^::ffff:/, "") || "unknown";
  if (!address.includes(":")) return address;
  // "2401:db8::1" is a short way to write "2401:db8:0:0:0:0:0:1".
  const [left = [], right = []] = address.split("::").map((part) => part.split(":"));
  return [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right].slice(0, 4).join(":");
}

/** A message when this visitor tried too often, or null. It is kept in memory, so each server counts for itself. */
export async function tooOften(what: keyof typeof shop.perVisitor): Promise<string | null> {
  const from = connectionOf((await headers()).get("x-forwarded-for"));
  return countTry(`${what} ${from}`, shop.perVisitor[what]) ? "Too many tries from your connection. Wait a while, then try again." : null;
}
