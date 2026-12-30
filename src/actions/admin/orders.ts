"use server";

import * as f from "@/lib/admin-forms";
import * as orders from "@/server/admin/orders";
import * as returns from "@/server/admin/returns";
import { staffAction } from "@/server/staff";

export const moveOrder = staffAction("orders.work", f.moveForm, async (data, by) => orders.moveOrder(by, data));
export const sendOrder = staffAction("orders.work", f.sendForm, async ({ number, ...shipment }, by) => orders.moveOrder(by, { number, from: "packed", shipment }));
export const moveMany = staffAction("orders.work", f.moveManyForm, async ({ from, number }, by) => {
  const { done, failed } = await orders.moveMany(by, number, from);
  const what = `${done} ${done === 1 ? "order" : "orders"} ${from === "placed" ? "confirmed" : "marked as packed"}.`;
  return failed.length ? { ok: false, error: `${what} Not changed, because someone else moved them: ${failed.join(", ")}.` } : { message: what };
});
export const deliveryFailed = staffAction("orders.work", f.failedForm, async (data, by) => orders.deliveryFailed(by, data));
export const cancelOrder = staffAction("orders.cancel", f.cancelForm, async (data, by) => orders.cancelByStaff(by, data));
export const changeAddress = staffAction("orders.cancel", f.fixAddressForm, async (data, by) => orders.changeAddress(by, data));
export const addNote = staffAction("orders", f.noteForm, async (data, by) => orders.addNote(by, data));

/** Customer care starts returns after a call. The warehouse then answers and checks them. */
export const startReturn = staffAction("orders.cancel", f.askReturnForm, async (data, staff, form) => void (await returns.askReturn({ staff }, { ...data, items: f.readPieces(form) })));
export const answerReturn = staffAction("returns", f.answerForm, async (data, by) => returns.answerReturn(by, data));
export const receiveReturn = staffAction("returns", f.receiveForm, async (data, by) => returns.receiveReturn(by, data));
export const finishWithRefund = staffAction("returns", f.returnRefundForm, async (data, by) => returns.finishWithRefund(by, data));
export const finishWithReplacement = staffAction("returns", f.replaceForm, async (data, by) => returns.finishWithReplacement(by, data));

export const giveBack = staffAction("refunds", f.giveBackForm, async (data, by) => orders.giveBack(by, data));
export const sendRefund = staffAction("refunds", f.sendRefundForm, async (data, by) => returns.sendRefund(by, data));
