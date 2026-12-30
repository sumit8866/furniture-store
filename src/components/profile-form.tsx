"use client";

import { saveProfile } from "@/actions/account";
import { checkProfile } from "@/lib/shop-forms";
import { Field, FormFrame, FormMessage, useForm } from "./form";

export function ProfileForm({ name, email, phone }: { name: string; email: string; phone: string }) {
  const form = useForm(saveProfile, {}, { check: checkProfile });
  const { state, pending } = form;
  return (
    <FormFrame use={form} className="form">
      <Field label="Full name" name="name" autoComplete="name" defaultValue={name} />
      <Field label="Mobile number (optional)" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" defaultValue={phone} />
      <p className="form-note">You log in with <b className="cut">{email}</b>.</p>
      <FormMessage done={state.ok && "Your details are saved."} />
      <button type="submit" className="button" disabled={pending}>{pending ? "Saving" : "Save details"}</button>
    </FormFrame>
  );
}
