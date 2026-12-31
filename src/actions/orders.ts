"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readForm, type FormState } from "@/lib/forms";
import { Problem } from "@/lib/problem";
import { askReturnForm, cancelReason, readPieces, trackForm, typedOrderNumber } from "@/lib/shop-forms";
import * as returns from "@/server/admin/returns";
import { tooOften } from "@/server/limit";
import { isTestMode } from "@/server/secrets";
import * as orders from "@/server/services/orders";
import { getCustomer } from "@/server/session";

/** Goes to another page and also updates the header, so the cart number is right there. */
function goTo(path: string): never {
  refresh();
  redirect(path);
}

const LOGIN_AGAIN = "Your login has ended. Log in again to continue.";
const numberField = typedOrderNumber;

const checkoutForm = z.object({
  address: z.coerce.number("Choose a delivery address.").int().min(1, "Choose a delivery address.").max(2_147_483_647),
  method: z.enum(["online", "cod"], "Choose how to pay."),
  total: z.coerce.number().int().min(0),
  key: z.uuid(),
});

export async function placeOrder(_: FormState, form: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) return { error: LOGIN_AGAIN };
  const checked = checkoutForm.safeParse(Object.fromEntries(["address", "method", "total", "key"].map((k) => [k, form.get(k) ?? undefined])));
  if (!checked.success) return { error: checked.error.issues[0]!.message };
  const { address, method, total, key } = checked.data;
  if (method === "online" && !isTestMode()) return { error: "Online payment is not ready yet. Choose cash on delivery." };
  let order: Awaited<ReturnType<typeof orders.placeOrder>>;
  try {
    order = await orders.placeOrder({ customerId: customer.id, addressId: address, method, seenTotalPaise: total, checkoutKey: key });
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    refresh();
    return { error: error.message, values: { method } };
  }
  goTo(order.needsPayment ? `/pay/${order.number}` : `/account/orders/${order.number}?new=1`);
}

/** The pretend bank. It works only in test mode, on the local sample database. */
export async function payTest(_: FormState, form: FormData): Promise<FormState> {
  if (!isTestMode()) return { error: "Test payments are turned off." };
  const customer = await getCustomer();
  if (!customer) return { error: LOGIN_AGAIN };
  const number = numberField.safeParse(form.get("number") ?? "");
  if (!number.success) return { error: "We could not find this order." };
  const paid = form.get("result") === "paid";
  try {
    const payment = await orders.startPayment({ customerId: customer.id, number: number.data, gateway: "test" });
    await orders.settlePayment({ ...payment, paid, gatewayPaymentId: `test_${randomUUID()}` });
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    refresh();
    return { error: error.message };
  }
  if (!paid) return { error: "The payment failed. No money was taken. You can try again." };
  goTo(`/account/orders/${number.data}?new=1`);
}

export async function cancelOrder(_: FormState, form: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) return { error: LOGIN_AGAIN };
  const number = numberField.safeParse(form.get("number") ?? "");
  const reason = cancelReason.safeParse(form.get("reason") ?? "");
  if (!number.success) return { error: "We could not find this order." };
  if (!reason.success) return { fields: { reason: reason.error.issues[0]!.message } };
  try {
    await orders.cancelOrder({ customerId: customer.id, number: number.data, reason: reason.data });
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return { error: error.message };
  }
  refresh();
  return { ok: true };
}

/** The customer confirms that the order arrived. */
export async function receiveOrder(_: FormState, form: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) return { error: LOGIN_AGAIN };
  const number = numberField.safeParse(form.get("number") ?? "");
  if (!number.success) return { error: "We could not find this order." };
  try {
    await orders.confirmArrival({ customerId: customer.id, number: number.data });
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return { error: error.message };
  }
  refresh();
  return { ok: true };
}

/** Asks the store to take products back. */
export async function askReturn(_: FormState, form: FormData): Promise<FormState> {
  const customer = await getCustomer();
  if (!customer) return { error: LOGIN_AGAIN };
  const read = readForm(askReturnForm, form);
  if ("state" in read) return read.state;
  try {
    await returns.askReturn({ customerId: customer.id }, { ...read.data, items: readPieces(form) });
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return { ...(error.field ? { fields: { [error.field]: error.message } } : { error: error.message }), values: read.data };
  }
  refresh();
  return { ok: true };
}

/** Leaves the payment page. The order is cancelled and the products go back in the cart. */
export async function leavePayment(form: FormData) {
  const customer = await getCustomer();
  const number = numberField.safeParse(form.get("number") ?? "");
  if (customer && number.success) {
    try {
      await orders.cancelOrder({ customerId: customer.id, number: number.data, reason: "Payment stopped by the customer", onlyUnpaid: true });
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
    }
  }
  goTo("/cart");
}

export type TrackState = FormState & { order?: Awaited<ReturnType<typeof orders.trackOrder>> };

export async function trackOrder(_: TrackState, form: FormData): Promise<TrackState> {
  const values = { number: String(form.get("number") ?? "").slice(0, 40), email: String(form.get("email") ?? "").slice(0, 120) };
  const read = readForm(trackForm, form);
  if ("state" in read) return { fields: read.state.fields, values };
  const stop = await tooOften("trackOrder");
  if (stop) return { error: stop, values };
  const order = await orders.trackOrder(read.data.number, read.data.email);
  return order ? { order, values } : { error: "No order matches this number and email. Check both and try again.", values };
}
