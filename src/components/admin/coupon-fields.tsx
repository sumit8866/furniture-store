"use client";

import { useState } from "react";
import { Check, Field, Select } from "../form";

export type CouponStart = { kind: "percent" | "flat" | "delivery"; value: string; maxDiscountPaise: string; minOrderPaise: string; title: string; firstOrderOnly: boolean; perCustomerLimit: string; totalLimit: string; startsOn: string; endsOn: string; isActive: boolean; sort: number };

/** The rules of a coupon. Fields that do not fit the chosen type are not shown. */
export function CouponFields({ start: c }: { start: CouponStart }) {
  const [kind, setKind] = useState(c.kind);
  return (
    <>
      <div className="cols">
        <Select label="Type" name="kind" value={kind} onChange={(e) => setKind(e.currentTarget.value as CouponStart["kind"])}><option value="percent">Percent off</option><option value="flat">Fixed amount off</option><option value="delivery">Free delivery</option></Select>
        {kind === "delivery" ? <input type="hidden" name="value" value="0" /> : <Field key={kind} label={kind === "percent" ? "Percent" : "Discount in rupees"} name="value" inputMode="decimal" defaultValue={kind === c.kind ? c.value : ""} />}
        {kind === "percent" ? <Field label="Highest discount in rupees" name="maxDiscountPaise" inputMode="decimal" defaultValue={c.maxDiscountPaise} hint="Leave empty for no limit." /> : <input type="hidden" name="maxDiscountPaise" value="" />}
      </div>
      <div className="cols">
        <Field label="Lowest order in rupees" name="minOrderPaise" inputMode="decimal" defaultValue={c.minOrderPaise} hint="Price of the products, without delivery." />
        <Field label="Uses for each customer" name="perCustomerLimit" inputMode="numeric" defaultValue={c.perCustomerLimit} hint="Leave empty for no limit." />
        <Field label="Uses in total" name="totalLimit" inputMode="numeric" defaultValue={c.totalLimit} hint="Leave empty for no limit." />
      </div>
      <div className="cols">
        <Field label="First day (optional)" name="startsOn" type="date" defaultValue={c.startsOn} />
        <Field label="Last day (optional)" name="endsOn" type="date" defaultValue={c.endsOn} hint="The coupon works until the end of this day." />
        <Field label="Place in the list" name="sort" inputMode="numeric" defaultValue={c.sort} />
      </div>
      <Field label="Text for shoppers (optional)" name="title" defaultValue={c.title} maxLength={80} hint="Leave empty and we write it from the rules." />
      <Check label="Only for a customer's first order" name="firstOrderOnly" defaultChecked={c.firstOrderOnly} />
      <Check label="Coupon is on" name="isActive" defaultChecked={c.isActive} hint="Coupons that are on show in the shop, on the home page and in the cart." />
    </>
  );
}
