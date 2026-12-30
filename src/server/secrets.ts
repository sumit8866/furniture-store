import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** A long random key for a cookie. Only its scrambled copy goes in the database. */
export const newToken = () => randomBytes(32).toString("base64url");
export const hash = (text: string) => createHash("sha256").update(text).digest("hex");
export const newLoginCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export function sameHash(a: string, b: string) {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}

/* No 0, O, 1, I or L, so a number is easy to read out on the phone. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const newCode = (start: string) => `${start}${Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;
export const newOrderNumber = () => newCode("GG");

/**
 * Test mode shows login codes on the page and uses a pretend bank.
 * "npm run dev" and "npm start" turn it on only for the local database, never for a real one.
 * It is never on at Vercel, where everybody could open the admin.
 * STORE_REAL_LOGIN=1 turns it off for the local database too.
 */
export const isTestMode = () => process.env.STORE_TEST_MODE === "1" && !process.env.VERCEL;
