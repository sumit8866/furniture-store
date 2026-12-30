import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { addCoupon, deleteCoupon, saveCoupon } from "@/actions/admin/store";
import { ActionForm } from "@/components/admin/action-form";
import { CouponFields } from "@/components/admin/coupon-fields";
import { Head, Panel } from "@/components/admin/parts";
import { Field } from "@/components/form";
import { formatPaise, plainRupees } from "@/lib/money";
import { idOf } from "@/lib/query";
import { getCoupon } from "@/server/admin/offers";
import { indianDay } from "@/lib/dates";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Coupon" };

/** /admin/coupons/new adds one. */
export default async function CouponPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await needStaff("offers", `/admin/coupons/${encodeURIComponent(id)}`);
  const number = idOf(id);
  const c = number ? await getCoupon(number) : null;
  if (!c && id !== "new") notFound();
  const start = c
    ? {
        kind: c.kind, value: c.kind === "flat" ? plainRupees(c.value) : String(c.value), maxDiscountPaise: c.maxDiscountPaise === null ? "" : plainRupees(c.maxDiscountPaise), minOrderPaise: plainRupees(c.minOrderPaise), title: c.title, firstOrderOnly: c.firstOrderOnly,
        perCustomerLimit: String(c.perCustomerLimit ?? ""), totalLimit: String(c.totalLimit ?? ""), startsOn: c.startsAt ? indianDay(c.startsAt) : "", endsOn: c.endsAt ? indianDay(new Date(c.endsAt.getTime() - 1)) : "", isActive: c.isActive, sort: c.sort,
      }
    : { kind: "percent" as const, value: "", maxDiscountPaise: "", minOrderPaise: "0", title: "", firstOrderOnly: false, perCustomerLimit: "1", totalLimit: "", startsOn: "", endsOn: "", isActive: true, sort: 10 };
  return (
    <>
      <Head title={c ? c.code : "Add a coupon"} back={["/admin/coupons", "Coupons"]} note={c && `Used ${c.uses} ${c.uses === 1 ? "time" : "times"}, ${formatPaise(c.savedPaise)} discount given.`} />
      <Panel className="medium">
        <ActionForm action={c ? saveCoupon : addCoupon} check={c ? "saveCoupon" : "addCoupon"} submit={c ? "Save changes" : "Add coupon"} done="Coupon saved" hidden={c ? { id: c.id } : undefined}>
          {!c && <Field label="Code" name="code" maxLength={20} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="DIWALI10" hint="What shoppers type. It cannot change later." />}
          <CouponFields start={start} />
        </ActionForm>
      </Panel>
      {c && <Panel className="medium">{c.uses > 0 ? <p className="soft">Orders used this coupon, so it cannot be deleted. Turn it off to stop it.</p> : <ActionForm action={deleteCoupon} submit="Delete this coupon" tone="danger" hidden={{ id: c.id }} confirm={{ title: `Delete ${c.code}?`, text: "This cannot be undone.", yes: "Delete" }} />}</Panel>}
    </>
  );
}
