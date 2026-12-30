import "server-only";
import { getDb } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { isDuplicate } from "@/server/db/store";
import { couponTitle } from "@/lib/pricing";
import { Problem } from "@/lib/problem";
import type { Staff } from "@/lib/staff";
import { diff, record } from "./activity";
import { dayStart } from "./orders";

const HOME = "/admin/coupons";
type Coupon = Row<"coupons">;
export type CouponInput = Pick<Coupon, "kind" | "value" | "maxDiscountPaise" | "minOrderPaise" | "title" | "firstOrderOnly" | "perCustomerLimit" | "totalLimit" | "isActive" | "sort"> & { startsOn: string | null; endsOn: string | null };

/** A coupon starts when its first day starts, and ends when its last day is over, in Indian time. */
function toRow({ startsOn, endsOn, title, ...rest }: CouponInput) {
  const row = { ...rest, maxDiscountPaise: rest.kind === "percent" ? rest.maxDiscountPaise : null, startsAt: startsOn ? dayStart(startsOn) : null, endsAt: endsOn ? new Date(dayStart(endsOn).getTime() + 86_400_000) : null };
  return { ...row, title: title || couponTitle(row) };
}

export async function listCoupons(now = new Date()) {
  const db = getDb();
  const [rows, used] = await Promise.all([db.coupons.find({}, { sort: { isActive: -1, sort: 1, id: 1 } }), db.couponUses.find()]);
  const saved = new Map((await db.orders.find({ id: { $in: used.map((u) => u.orderId) } }, { pick: ["id", "couponPaise"] })).map((o) => [o.id, o.couponPaise]));
  return rows.map((c) => {
    const mine = used.filter((u) => u.couponId === c.id);
    return { ...c, uses: mine.length, savedPaise: mine.reduce((n, u) => n + (saved.get(u.orderId) ?? 0), 0) };
  }).map((c) => ({
    ...c,
    state: !c.isActive ? ("paused" as const) : c.endsAt && c.endsAt <= now ? ("ended" as const) : c.startsAt && c.startsAt > now ? ("planned" as const) : c.totalLimit !== null && c.uses >= c.totalLimit ? ("used up" as const) : ("running" as const),
  }));
}

export async function getCoupon(id: number) {
  return (await listCoupons()).find((c) => c.id === id) ?? null;
}

export async function addCoupon(by: Staff, code: string, input: CouponInput) {
  try {
    await getDb().transaction(async (tx) => {
      const made = await tx.coupons.insert({ code, ...toRow(input) });
      await record(tx, by, { area: "offers", text: `added the coupon ${code}`, href: `${HOME}/${made.id}` });
    });
  } catch (error) {
    if (isDuplicate(error)) throw new Problem("A coupon with this code already exists.", "code");
    throw error;
  }
}

export async function saveCoupon(by: Staff, id: number, input: CouponInput) {
  await getDb().transaction(async (tx) => {
    const before = await tx.coupons.lockOne({ id });
    if (!before) throw new Problem("This coupon was not found.");
    const after = toRow(input);
    const changes = diff(before as unknown as Record<string, unknown>, after);
    if (Object.keys(changes).length === 0) return;
    await tx.coupons.update({ id }, after);
    await record(tx, by, { area: "offers", text: `changed the coupon ${before.code}`, href: `${HOME}/${id}`, changes });
  });
}

export async function deleteCoupon(by: Staff, id: number) {
  await getDb().transaction(async (tx) => {
    const coupon = await tx.coupons.lockOne({ id });
    if (!coupon) throw new Problem("This coupon was already deleted.");
    if (await tx.couponUses.has({ couponId: id })) throw new Problem("Orders used this coupon, so it cannot be deleted. Pause it instead.");
    await tx.coupons.remove({ id });
    await record(tx, by, { area: "offers", text: `deleted the coupon ${coupon.code}`, href: HOME });
  });
}

/* ---------- Bank offers ---------- */

export const listBankOffers = () => getDb().bankOffers.find({}, { sort: { sort: 1, id: 1 } });

export async function saveBankOffer(by: Staff, input: { id: number | null; title: string; minOrderPaise: number; isActive: boolean; sort: number }) {
  const { id, ...data } = input;
  await getDb().transaction(async (tx) => {
    if (id) await tx.bankOffers.update({ id }, data);
    else await tx.bankOffers.insert(data);
    await record(tx, by, { area: "offers", text: `${id ? "changed" : "added"} the bank offer "${data.title}"`, href: HOME });
  });
}

export async function deleteBankOffer(by: Staff, id: number) {
  await getDb().transaction(async (tx) => {
    const [gone] = await tx.bankOffers.remove({ id });
    if (gone) await record(tx, by, { area: "offers", text: `deleted the bank offer "${gone.title}"`, href: HOME });
  });
}
