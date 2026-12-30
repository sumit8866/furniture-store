import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { siteUrl } from "@/config/brand";
import { shop } from "@/config/shop";
import type { Owner } from "./services/cart";
import { findCustomer } from "./services/customers";
import { newToken } from "./secrets";

/* The only file that reads or writes cookies. */

const LOGIN = "login";
const GUEST = "guest";
const DAY = 24 * 60 * 60;
const options = (days: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: siteUrl.startsWith("https://"), path: "/", maxAge: days * DAY });

/** The logged-in customer, or null. Asks the database once for each page. */
export const getCustomer = cache(async () => {
  const token = (await cookies()).get(LOGIN)?.value;
  return token ? findCustomer(token) : null;
});

export const getGuestKey = async () => (await cookies()).get(GUEST)?.value;

/** Whose cart to show. Null for a new visitor who has not saved anything yet. */
export const getOwner = cache(async (): Promise<Owner | null> => {
  const customer = await getCustomer();
  if (customer) return { customerId: customer.id };
  const guest = await getGuestKey();
  return guest ? { guest } : null;
});

/** The same, but gives a new visitor a cart cookie. Only for actions, because pages cannot set cookies. */
export async function getOrMakeOwner(): Promise<Owner> {
  const owner = await getOwner();
  if (owner) return owner;
  const guest = newToken();
  (await cookies()).set(GUEST, guest, options(shop.guestCartDays));
  return { guest };
}

/** Sends a visitor to the login page, and back to this page after it. */
export async function needCustomer(next: string) {
  return (await getCustomer()) ?? redirect(`/login?next=${encodeURIComponent(next)}`);
}

export async function startSession(token: string) {
  const jar = await cookies();
  jar.set(LOGIN, token, options(shop.login.sessionDays));
  jar.delete(GUEST);
}

export const getLoginKey = async () => (await cookies()).get(LOGIN)?.value;
export const forgetLogin = async () => void (await cookies()).delete(LOGIN);
