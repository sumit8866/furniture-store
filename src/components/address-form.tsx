"use client";

import Link from "next/link";
import { saveAddress } from "@/actions/account";
import { STATES } from "@/lib/forms";
import { checkAddress } from "@/lib/shop-forms";
import type { Address } from "@/server/services/customers";
import { Field, FormFrame, FormMessage, Select, useForm } from "./form";

export function AddressForm({ address, start, from, back }: { address?: Address; start?: { name: string; phone: string; pincode: string }; from: "checkout" | "account"; back?: string }) {
  const form = useForm(saveAddress, {}, { check: checkAddress });
  const { pending } = form;
  const first = address ?? start;
  return (
    <FormFrame use={form} className="form form-grid">
      <input type="hidden" name="from" value={from} />
      {address && <input type="hidden" name="id" value={address.id} />}
      <Field label="Full name" name="name" autoComplete="name" defaultValue={first?.name} />
      <Field label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" defaultValue={first?.phone} hint="The delivery team calls this number." />
      <div className="wide"><Field label="House or flat number, building, street" name="line1" autoComplete="address-line1" defaultValue={address?.line1} /></div>
      <div className="wide"><Field label="Area and landmark (optional)" name="line2" autoComplete="address-line2" defaultValue={address?.line2} /></div>
      <Field label="Pincode" name="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} defaultValue={first?.pincode} />
      <Field label="City" name="city" autoComplete="address-level2" defaultValue={address?.city} />
      <Select label="State" name="state" autoComplete="address-level1" defaultValue={address?.state ?? ""}>
        <option value="" disabled>Choose a state</option>
        {STATES.map((s) => <option key={s}>{s}</option>)}
      </Select>
      <Select label="Address type" name="kind" defaultValue={address?.kind ?? "home"}>
        <option value="home">Home</option>
        <option value="office">Office</option>
        <option value="other">Other</option>
      </Select>
      <FormMessage />
      <div className="wide form-actions">
        <button type="submit" className="button" disabled={pending}>{pending ? "Saving" : from === "checkout" ? "Save and deliver here" : "Save address"}</button>
        {back && <Link href={back} scroll={false} className="button button-line">Cancel</Link>}
      </div>
    </FormFrame>
  );
}
