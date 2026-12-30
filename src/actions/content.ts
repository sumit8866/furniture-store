"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { idField } from "@/lib/admin-forms";
import { ENQUIRIES, ENQUIRY_KINDS } from "@/lib/enquiries";
import { readForm, type FormState } from "@/lib/forms";
import { Problem } from "@/lib/problem";
import { enquiryForm, reviewForm } from "@/lib/shop-forms";
import { tooOften } from "@/server/limit";
import { sendEnquiry } from "@/server/services/enquiries";
import { saveReview } from "@/server/services/reviews";
import { getCustomer } from "@/server/session";

/** The contact, business and repair forms. */
export async function sendMessage(_: FormState, form: FormData): Promise<FormState> {
  const kind = z.enum(ENQUIRY_KINDS).safeParse(form.get("kind"));
  if (!kind.success) return { error: "This form is not complete. Load the page again." };
  const read = readForm(enquiryForm(kind.data), form);
  if ("state" in read) return read.state;
  // People cannot see this field, so only a program fills it. It gets the normal answer, and nothing is kept.
  if (form.get("extra")) return { ok: true };
  const { name, phone, email, message } = read.data;
  const details = Object.fromEntries(ENQUIRIES[kind.data].fields.map((f) => [f.name, String((read.data as Record<string, unknown>)[f.name] ?? "")]));
  const stop = await tooOften("message");
  if (stop) return { error: stop, values: { name, phone, email, message, ...details } };
  try {
    const customer = await getCustomer();
    return { ok: true, message: await sendEnquiry({ kind: kind.data, name, phone, email, message, details, customerId: customer?.id ?? null }) };
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return { error: error.message, values: { name, phone, email, message, ...details } };
  }
}

export async function writeReview(_: FormState, form: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) return { error: "Your login has ended. Log in again to continue." };
  const product = idField.safeParse(form.get("product"));
  if (!product.success) return { error: "This product was not found." };
  const read = readForm(reviewForm, form);
  if ("state" in read) return read.state;
  try {
    await saveReview(customer.id, product.data, read.data);
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return { error: error.message, values: { ...read.data, rating: String(read.data.rating) } };
  }
  refresh();
  redirect("/account/reviews?sent=1");
}
