import "server-only";
import { cache } from "react";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { siteUrl } from "@/config/brand";
import { shop } from "@/config/shop";
import { readForm, type FormState } from "@/lib/forms";
import { Problem } from "@/lib/problem";
import { can, type Permission, type Staff } from "@/lib/staff";
import { findStaff } from "./admin/staff";

/* Who is using the admin. Every admin page calls needStaff, and every admin action is made with staffAction. */

const COOKIE = "staff";
/** The cookie is sent only to /admin. Other websites cannot use it to change anything. */
const options = { httpOnly: true, sameSite: "lax" as const, secure: siteUrl.startsWith("https://"), path: "/admin" };

export const getStaffKey = async () => (await cookies()).get(COOKIE)?.value;
export const setStaffKey = async (token: string) => void (await cookies()).set(COOKIE, token, { ...options, maxAge: shop.staffLogin.sessionHours * 3600 });
export const forgetStaffKey = async () => void (await cookies()).set(COOKIE, "", { ...options, maxAge: 0 });

export const getStaff = cache(async (): Promise<Staff | null> => {
  const token = await getStaffKey();
  return token ? findStaff(token) : null;
});

/** For pages: sends visitors to the staff login, and staff without this permission to a page that explains it. */
export async function needStaff(permission: Permission | null, here: string): Promise<Staff> {
  const staff = (await getStaff()) ?? redirect(`/admin/login?next=${encodeURIComponent(here)}`);
  if (permission && !can(staff, permission)) redirect("/admin/no-access");
  return staff;
}

/**
 * For downloads and uploads: gives the staff member, or the answer to send back.
 * Uploads must come from this website, so another website cannot send one with a logged-in browser.
 */
export async function staffFor(permission: Permission, request?: Request): Promise<Staff | Response> {
  const staff = await getStaff();
  if (!staff) return Response.json({ error: LOGIN_AGAIN }, { status: 401 });
  if (!can(staff, permission)) return Response.json({ error: NOT_ALLOWED }, { status: 403 });
  if (request && request.headers.get("sec-fetch-site") !== "same-origin" && request.headers.get("origin") !== siteUrl) return Response.json({ error: "This upload did not come from the admin." }, { status: 403 });
  return staff;
}

const NOT_ALLOWED = "Your role does not allow this. Ask the owner.";
const LOGIN_AGAIN = "Your login has ended. Open the staff login in a new tab, log in, then try again here.";

/**
 * Makes a server action for staff. It checks the login, the permission and every field before the work starts.
 * A Problem comes back as a message. The page is shown again with the new data after it worked.
 */
export function staffAction<T extends z.ZodObject>(permission: Permission, schema: T, work: (data: z.infer<T>, staff: Staff, form: FormData) => Promise<FormState | void>) {
  return async (_: FormState, form: FormData): Promise<FormState> => {
    const staff = await getStaff();
    if (!staff) return { error: LOGIN_AGAIN };
    if (!can(staff, permission)) return { error: NOT_ALLOWED };
    const read = readForm(schema, form);
    if ("state" in read) return { ...read.state, error: read.state.error ?? "Check the marked fields." };
    try {
      const state = (await work(read.data, staff, form)) ?? {};
      refresh();
      return { ok: true, ...state };
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      refresh();
      return error.field ? { fields: { [error.field]: error.message } } : { error: error.message };
    }
  };
}
