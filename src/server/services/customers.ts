import "server-only";
import { getDb } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { mailIsReady, sendLoginCode } from "@/server/mail";
import { hash, isTestMode, newLoginCode, newToken, sameHash } from "@/server/secrets";
import { shop } from "@/config/shop";
import type { AddressInput } from "@/lib/forms";
import { Problem } from "@/lib/problem";
import { mergeGuestCart } from "./cart";

export type Customer = Pick<Row<"customers">, "id" | "phone" | "name" | "email">;

const MINUTE = 60_000;
const later = (from: Date, ms: number) => new Date(from.getTime() + ms);

/* ---------- Login with a code ---------- */

/** Makes a login code and sends it by email. In test mode nothing is sent: the code comes back so the page can show it. */
export async function requestCode(email: string, now = new Date()): Promise<{ testCode?: string }> {
  const test = isTestMode();
  if (!test && !mailIsReady()) throw new Problem("Login is not ready yet. The store still has to set up email.");
  const rules = shop.login;
  const code = newLoginCode();
  const id = await getDb().transaction(async (tx) => {
    // One request at a time for each email address, so the limits below cannot be raced.
    await tx.hold(`login ${email}`);
    const recent = await tx.loginCodes.find({ email, createdAt: { $gt: later(now, -60 * MINUTE) } }, { sort: { createdAt: -1 } });
    const wait = recent[0] ? Math.ceil((recent[0].createdAt.getTime() + rules.resendSeconds * 1000 - now.getTime()) / 1000) : 0;
    if (wait > 0) throw new Problem(`Wait ${wait} ${wait === 1 ? "second" : "seconds"}, then ask for a new code.`);
    if (recent.length >= rules.codesPerHour) throw new Problem("Too many codes for this email. Try again in an hour.");
    await tx.loginCodes.update({ email, usedAt: null }, { usedAt: now });
    const salt = newToken();
    return (await tx.loginCodes.insert({ email, salt, codeHash: hash(salt + code), expiresAt: later(now, rules.codeMinutes * MINUTE), createdAt: now })).id;
  });
  if (test) return { testCode: code };
  try {
    await sendLoginCode(email, code, rules.codeMinutes);
  } catch (error) {
    // The reason is for the shop's log only. The customer may try again at once, because no code went out.
    console.error("A login email was not sent:", error instanceof Error ? error.message : error);
    await getDb().loginCodes.remove({ id });
    throw new Problem("We could not send the email. Check the address and try again.");
  }
  return {};
}

/** True when this email has no account yet, or an old account without a name. The login form then asks for the name. */
export const isNewCustomer = async (email: string) => !(await getDb().customers.one({ email }))?.name;

/** Checks the code, makes the account if it is new, and joins the guest cart. Returns the key for the login cookie. */
export async function verifyCode(input: { email: string; code: string; name?: string; guest?: string; now?: Date }): Promise<string> {
  const db = getDb();
  const now = input.now ?? new Date();
  // The try is counted before the code is compared, and it stays counted when the code is wrong.
  const tried = await db.loginCodes.updateOne({ email: input.email, usedAt: null, expiresAt: { $gt: now }, attempts: { $lt: shop.login.attemptsPerCode } }, {}, { attempts: 1 }, { id: -1 });
  if (!tried) throw new Problem("This code has ended. Ask for a new one.");
  if (!sameHash(tried.codeHash, hash(tried.salt + input.code))) {
    const left = shop.login.attemptsPerCode - tried.attempts;
    throw new Problem(left > 0 ? `This code is not right. You have ${left} more ${left === 1 ? "try" : "tries"}.` : "This code is not right. Ask for a new one.");
  }
  const token = newToken();
  await db.transaction(async (tx) => {
    if (!(await tx.loginCodes.updateOne({ id: tried.id, usedAt: null }, { usedAt: now }))) throw new Problem("This code was already used. Ask for a new one.");
    const customer = (await tx.customers.one({ email: input.email })) ?? (await tx.customers.insert({ email: input.email, name: input.name ?? "" }));
    if (customer.blockedAt) throw new Problem("This account is blocked. Contact the store.");
    if (input.name && !customer.name) await tx.customers.update({ id: customer.id, name: "" }, { name: input.name });
    if (input.guest) await mergeGuestCart(tx, input.guest, customer.id);
    await tx.sessions.insert({ tokenHash: hash(token), customerId: customer.id, expiresAt: later(now, shop.login.sessionDays * 24 * 60 * MINUTE) });
  });
  return token;
}

export async function findCustomer(token: string, now = new Date()): Promise<Customer | null> {
  const db = getDb();
  const session = await db.sessions.one({ tokenHash: hash(token), expiresAt: { $gt: now } });
  return session ? db.customers.one({ id: session.customerId, blockedAt: null }, { pick: ["id", "phone", "name", "email"] }) : null;
}

export const endSession = (token: string) => getDb().sessions.remove({ tokenHash: hash(token) });

/** Clears login codes, logins and guest carts that nobody can use any more. */
export async function clearOld(now = new Date()) {
  const db = getDb();
  await db.loginCodes.remove({ createdAt: { $lt: later(now, -24 * 60 * MINUTE) } });
  await db.sessions.remove({ expiresAt: { $lt: now } });
  await db.staffSessions.remove({ expiresAt: { $lt: now } });
  await db.staffInvites.remove({ expiresAt: { $lt: now } });
  // Each cart is looked at again and deleted in one step, because a guest may come back at this moment.
  const old = { customerId: null, updatedAt: { $lt: later(now, -shop.guestCartDays * 24 * 60 * MINUTE) } };
  for (const { id } of await db.carts.find(old, { pick: ["id"] })) await db.transaction((tx) => tx.carts.remove({ id, ...old }));
}

/* ---------- Profile and addresses. Every query names the customer, so nobody can reach another person's data. ---------- */

export const saveProfile = (customerId: number, data: { name: string; phone: string }) => getDb().customers.update({ id: customerId }, data);

const MAX_ADDRESSES = 20;
export type Address = Omit<Row<"addresses">, "customerId" | "createdAt" | "usedAt">;

export const listAddresses = (customerId: number): Promise<Address[]> => getDb().addresses.find({ customerId }, { sort: { usedAt: -1, id: -1 }, pick: ["id", "kind", "name", "phone", "line1", "line2", "city", "state", "pincode"] });

/** Adds an address, or changes one when id is given. Returns its id. */
export async function saveAddress(customerId: number, data: AddressInput, id?: number): Promise<number> {
  const db = getDb();
  if (id !== undefined) {
    if ((await db.addresses.update({ id, customerId }, data)) === 0) throw new Problem("This address was removed. Add it again.");
    return id;
  }
  if ((await db.addresses.count({ customerId })) >= MAX_ADDRESSES) throw new Problem(`You can save up to ${MAX_ADDRESSES} addresses. Remove one first.`);
  const row = await db.addresses.insert({ ...data, customerId });
  await db.customers.update({ id: customerId, name: "" }, { name: data.name });
  await db.customers.update({ id: customerId, phone: "" }, { phone: data.phone });
  return row.id;
}

export const removeAddress = (customerId: number, id: number) => getDb().addresses.remove({ id, customerId });
