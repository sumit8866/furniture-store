"use client";

import { loginSample, loginStaff, openInvite } from "@/actions/admin/login";
import { checkInvite, checkStaffLogin } from "@/lib/admin-checks";
import { ROLE_KEYS, ROLES } from "@/lib/staff";
import { Field, FormFrame, FormMessage, useForm } from "../form";

export function StaffLogin({ next }: { next: string }) {
  const form = useForm(loginStaff, {}, { check: checkStaffLogin });
  const { pending } = form;
  return (
    <FormFrame use={form} className="form">
      <input type="hidden" name="next" value={next} />
      <Field label="Email" name="email" type="email" autoComplete="username" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      <FormMessage />
      <button type="submit" className="button" disabled={pending}>{pending ? "Checking" : "Log in"}</button>
      <p className="soft">Forgot your password? Ask the owner for a new login link.</p>
    </FormFrame>
  );
}

/** Only on the local sample store. */
export function SampleLogin({ next }: { next: string }) {
  const form = useForm(loginSample, {});
  const { pending } = form;
  return (
    <FormFrame use={form} className="sample-login">
      <input type="hidden" name="next" value={next} />
      <p><b>Test mode.</b> Open the admin as one of these sample people. No password is needed.</p>
      <ul>{ROLE_KEYS.map((role) => <li key={role}><button type="submit" name="role" value={role} disabled={pending}><b>{ROLES[role].label}</b><span>{ROLES[role].text}</span></button></li>)}</ul>
      <FormMessage />
    </FormFrame>
  );
}

export function InviteForm({ token, email }: { token: string; email: string }) {
  const form = useForm(openInvite, {}, { check: checkInvite });
  const { pending } = form;
  return (
    <FormFrame use={form} className="form">
      <input type="hidden" name="token" value={token} />
      <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
      <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 letters or numbers. Three or four random words work well." />
      <Field label="The same password again" name="again" type="password" autoComplete="new-password" />
      <FormMessage />
      <button type="submit" className="button" disabled={pending}>{pending ? "Saving" : "Save and log in"}</button>
    </FormFrame>
  );
}
