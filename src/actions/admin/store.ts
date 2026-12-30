"use server";

import { siteUrl } from "@/config/brand";
import * as f from "@/lib/admin-forms";
import type { FormState } from "@/lib/forms";
import * as customers from "@/server/admin/customers";
import * as delivery from "@/server/admin/delivery";
import * as offers from "@/server/admin/offers";
import * as settings from "@/server/admin/settings";
import * as staff from "@/server/admin/staff";
import { staffAction } from "@/server/staff";
import { redirect } from "next/navigation";
import { z } from "zod";

/* ---------- Coupons and bank offers ---------- */

type Typed = z.infer<typeof f.couponForm> | z.infer<typeof f.newCouponForm>;
/** Gives the clean coupon, or the message for the wrong field. */
function readCoupon(typed: Typed): { coupon: offers.CouponInput } | { wrong: FormState } {
  const amount = f.couponAmount(typed);
  if ("field" in amount) return { wrong: { ok: false, error: "Check the marked fields.", fields: { [amount.field]: amount.message } } };
  const { kind, maxDiscountPaise, minOrderPaise, title, firstOrderOnly, perCustomerLimit, totalLimit, startsOn, endsOn, isActive, sort } = typed;
  return { coupon: { kind, value: amount.value, maxDiscountPaise, minOrderPaise, title, firstOrderOnly, perCustomerLimit, totalLimit, startsOn, endsOn, isActive, sort } };
}
export const addCoupon = staffAction("offers", f.newCouponForm, async (data, by) => {
  const read = readCoupon(data);
  if ("wrong" in read) return read.wrong;
  await offers.addCoupon(by, data.code, read.coupon);
  redirect("/admin/coupons");
});
export const saveCoupon = staffAction("offers", f.couponForm, async (data, by) => {
  const read = readCoupon(data);
  if ("wrong" in read) return read.wrong;
  await offers.saveCoupon(by, data.id, read.coupon);
});
export const deleteCoupon = staffAction("offers", f.idForm, async ({ id }, by) => {
  await offers.deleteCoupon(by, id);
  redirect("/admin/coupons");
});
export const saveBankOffer = staffAction("offers", f.bankOfferForm, async (data, by) => offers.saveBankOffer(by, data));
export const deleteBankOffer = staffAction("offers", f.idForm, async ({ id }, by) => offers.deleteBankOffer(by, id));

/* ---------- Delivery ---------- */

export const saveZone = staffAction("delivery", f.zoneForm, async (data, by) => delivery.saveZone(by, data));
export const deleteZone = staffAction("delivery", f.idForm, async ({ id }, by) => delivery.deleteZone(by, id));
export const savePrefix = staffAction("delivery", f.prefixForm, async (data, by) => delivery.savePrefix(by, data));
export const deletePrefix = staffAction("delivery", f.prefixForm.pick({ prefix: true }), async ({ prefix }, by) => delivery.deletePrefix(by, prefix));
export const saveHoliday = staffAction("delivery", f.holidayForm, async (data, by) => delivery.saveHoliday(by, data));
export const deleteHoliday = staffAction("delivery", f.holidayForm.pick({ day: true }), async ({ day }, by) => delivery.deleteHoliday(by, day));

/* ---------- Customers, staff and settings ---------- */

export const setBlocked = staffAction("customers", f.blockForm, async ({ id, blocked }, by) => customers.setBlocked(by, id, blocked));

const inviteLink = (token: string) => `${siteUrl}/admin/invite/${token}`;
export const addStaff = staffAction("staff", f.staffForm, async (data, by) => ({ message: `${data.name} added. Send them the link.`, link: inviteLink(await staff.addStaff(by, data)) }));
export const changeStaff = staffAction("staff", f.changeStaffForm, async (data, by) => staff.changeStaff(by, data));
export const inviteAgain = staffAction("staff", f.idForm, async ({ id }, by) => ({ message: "New link made", link: inviteLink(await staff.inviteAgain(by, id)) }));

export const saveSettings = staffAction("settings", f.settingsForm, async (s, by) => {
  if (!f.gstinFits(s.gstin, s.sellerState)) return { ok: false, error: "Check the marked fields.", fields: { gstin: f.GSTIN_STATE } };
  await settings.saveSettings(by, {
    seller: { name: s.sellerName, address: s.sellerAddress, state: s.sellerState, gstin: s.gstin, phone: s.sellerPhone, email: s.sellerEmail },
    payOnline: s.payOnline, payCash: s.payCash, cashLimitPaise: s.cashLimitPaise, lowStock: s.lowStock, returnDays: s.returnDays,
  });
});
