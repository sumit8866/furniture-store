"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { sendMessage } from "@/actions/content";
import { ENQUIRIES, type EnquiryKind } from "@/lib/enquiries";
import { checkEnquiry } from "@/lib/shop-forms";
import { Field, FormFrame, FormMessage, Select, TextArea, useForm } from "./form";

type Person = { name: string; phone: string; email: string };

/** The contact, business or repair form. After sending, the number of the message takes its place. */
export function EnquiryForm({ kind, person }: { kind: EnquiryKind; person: Person }) {
  const form = useForm(sendMessage, {}, { check: checkEnquiry[kind] });
  const { state, pending } = form;
  const thanks = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (state.ok) thanks.current?.focus();
  }, [state.ok]);
  const { fields, button, message } = ENQUIRIES[kind];
  if (state.ok) {
    return (
      <section className="sent" role="status">
        <h2 ref={thanks} tabIndex={-1}>We have your message</h2>
        <p>Our team reads it and calls or writes to you.{state.message && <> Your message number is <b>{state.message}</b>.</>}</p>
      </section>
    );
  }
  return (
      <FormFrame use={form} className="form form-grid enquiry" id="form">
        <input type="hidden" name="kind" value={kind} />
        <div className="trap" aria-hidden="true"><label>Leave this empty<input name="extra" tabIndex={-1} autoComplete="off" /></label></div>
        <Field label="Your name" name="name" autoComplete="name" maxLength={80} defaultValue={person.name} />
        <Field label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" defaultValue={person.phone} />
        <Field label="Email (optional)" name="email" type="email" autoComplete="email" maxLength={120} defaultValue={person.email} />
        {fields.map((f) =>
          f.options ? (
            <Select key={f.name} label={f.label} name={f.name} defaultValue="">
              <option value="" disabled={Boolean(f.needed)}>{f.needed ? "Choose" : "Not sure yet"}</option>
              {f.options.map((o) => <option key={o}>{o}</option>)}
            </Select>
          ) : (
            <Field key={f.name} label={f.label} name={f.name} maxLength={f.max} hint={f.hint} {...(f.check === "pincode" && { inputMode: "numeric", autoComplete: "postal-code" })} {...(f.check === "order" && { autoCapitalize: "characters", autoComplete: "off", spellCheck: false })} />
          ),
        )}
        <div className="wide"><TextArea label={message} name="message" rows={5} maxLength={1500} /></div>
        <FormMessage />
        <button type="submit" className="button wide" disabled={pending}>{pending ? "Sending" : button}</button>
        <p className="form-note wide">We use your details only to answer you. <Link href="/pages/privacy">Privacy</Link></p>
      </FormFrame>
  );
}
