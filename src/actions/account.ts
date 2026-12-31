"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { addressForm, emailField, profileForm, readForm, safeNext, type FormState } from "@/lib/forms";
import { Problem } from "@/lib/problem";
import { checkCode, checkSignUp } from "@/lib/shop-forms";
import * as customers from "@/server/services/customers";
import { tooOften } from "@/server/limit";
import { forgetLogin, getCustomer, getGuestKey, getLoginKey, startSession } from "@/server/session";

const LOGIN_AGAIN = "Your login has ended. Log in again to continue.";
const idField = z.coerce.number().int().min(1).max(2_147_483_647);

/** Gives the message of a Problem. Any other error is a fault in the shop, so it goes on to the error page. */
function messageOf(error: unknown) {
  if (error instanceof Problem) return error.message;
  throw error;
}

export type LoginState = FormState & { email?: string; isNew?: boolean; testCode?: string; sentAt?: number };

/** One action for all steps of the login page: ask for a code, then check it. A new customer also gives a name. */
export async function login(state: LoginState, form: FormData): Promise<LoginState> {
  const step = form.get("step");
  if (step === "change") return { values: { email: state.email ?? "" } };
  const read = (name: string) => {
    const typed = form.get(name);
    return typeof typed === "string" ? typed : "";
  };
  const typed = emailField.safeParse(read("email"));
  if (!typed.success) return { fields: { email: typed.error.issues[0]!.message }, values: { email: read("email") } };
  const email = typed.data;
  const values = { name: read("name") };

  if (step === "code") {
    // The database decides who is new, not the page.
    const isNew = await customers.isNewCustomer(email);
    const back = (fields: Record<string, string>): LoginState => ({ ...state, email, isNew, error: undefined, fields, values });
    const wrong = (isNew ? checkSignUp : checkCode)(form);
    if (Object.keys(wrong).length > 0) return back(wrong);
    const stop = await tooOften("codeTry");
    if (stop) return back({ code: stop });
    try {
      await startSession(await customers.verifyCode({ email, code: read("code").trim(), name: isNew ? values.name.trim() : undefined, guest: await getGuestKey() }));
    } catch (error) {
      return back({ code: messageOf(error) });
    }
    redirect(safeNext(form.get("next")));
  }

  const stop = await tooOften("loginCode");
  if (stop) return { error: stop, values: { email } };
  try {
    const { testCode } = await customers.requestCode(email);
    return { email, isNew: await customers.isNewCustomer(email), testCode, sentAt: Date.now(), values };
  } catch (error) {
    // Asking again too soon keeps the shopper on the code step, where the first code still works.
    return state.email === email ? { ...state, fields: undefined, error: messageOf(error), values } : { error: messageOf(error), values: { email } };
  }
}

export async function logout() {
  const key = await getLoginKey();
  if (key) await customers.endSession(key);
  await forgetLogin();
  redirect("/");
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) return { error: LOGIN_AGAIN };
  const read = readForm(profileForm, form);
  if ("state" in read) return read.state;
  await customers.saveProfile(customer.id, read.data);
  refresh();
  return { ok: true, values: read.data };
}

/** Saves a new or changed address. From the checkout, it goes back there with this address chosen. */
export async function saveAddress(_: FormState, form: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) return { error: LOGIN_AGAIN };
  const read = readForm(addressForm, form);
  if ("state" in read) return read.state;
  const id = form.get("id") ? idField.safeParse(form.get("id")) : null;
  if (id && !id.success) return { error: "This address was removed. Add it again." };
  let saved: number;
  try {
    saved = await customers.saveAddress(customer.id, read.data, id?.data);
  } catch (error) {
    return { error: messageOf(error), values: read.data };
  }
  refresh();
  redirect(form.get("from") === "checkout" ? `/checkout?address=${saved}` : "/account/addresses");
}

export async function removeAddress(form: FormData) {
  const customer = await getCustomer();
  const id = idField.safeParse(form.get("id"));
  if (customer && id.success) await customers.removeAddress(customer.id, id.data);
  refresh();
}
