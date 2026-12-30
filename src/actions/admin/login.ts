"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { inviteForm, SAME_PASSWORD, staffLoginForm } from "@/lib/admin-forms";
import { readForm, safeNext, type FormState } from "@/lib/forms";
import { Problem } from "@/lib/problem";
import { ROLE_KEYS } from "@/lib/staff";
import * as staff from "@/server/admin/staff";
import { tooOften } from "@/server/limit";
import { forgetStaffKey, getStaffKey, setStaffKey } from "@/server/staff";

/* These run before someone is logged in, so they are the only admin actions without a permission. */

/** Only pages of the admin, so a link cannot send staff somewhere else after login. */
const adminNext = (next: unknown) => {
  const path = safeNext(next, "/admin");
  return /^\/admin(?:$|[/?])/.test(path) ? path : "/admin";
};

/** Runs a login and saves its key. Gives the message when it did not work. */
async function start(work: () => Promise<string>): Promise<FormState | null> {
  const stop = await tooOften("staffLogin");
  if (stop) return { error: stop };
  try {
    await setStaffKey(await work());
    return null;
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return { error: error.message };
  }
}

export async function loginStaff(_: FormState, form: FormData): Promise<FormState> {
  const read = readForm(staffLoginForm, form);
  if ("state" in read) return { fields: read.state.fields, values: { email: read.state.values!.email! } };
  const wrong = await start(() => staff.loginStaff(read.data));
  if (wrong) return { ...wrong, values: { email: read.data.email } };
  redirect(adminNext(read.data.next));
}

/** Test mode only. The service refuses it anywhere else. */
export async function loginSample(_: FormState, form: FormData): Promise<FormState> {
  const role = z.enum(ROLE_KEYS).safeParse(form.get("role"));
  if (!role.success) return { error: "Choose a role." };
  const wrong = await start(() => staff.loginAsSample(role.data));
  if (wrong) return wrong;
  redirect(adminNext(form.get("next")));
}

export async function openInvite(_: FormState, form: FormData): Promise<FormState> {
  const read = readForm(inviteForm, form);
  if ("state" in read) return { fields: read.state.fields };
  const { token, password, again } = read.data;
  if (password !== again) return { fields: { again: SAME_PASSWORD } };
  const wrong = await start(() => staff.choosePassword({ token, password }));
  if (wrong) return wrong;
  redirect("/admin");
}

export async function logoutStaff() {
  const key = await getStaffKey();
  if (key) await staff.endStaffSession(key);
  await forgetStaffKey();
  redirect("/admin/login");
}
