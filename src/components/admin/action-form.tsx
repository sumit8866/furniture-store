"use client";

import { useId, useRef, useState } from "react";
import { CHECKS, type CheckName } from "@/lib/admin-checks";
import type { FormState } from "@/lib/forms";
import { FormFrame, FormMessage, useForm } from "../form";
import { toast } from "../toaster";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  /** The name of the rules for the fields. Every form with fields needs it. A button alone does not. */
  check?: CheckName;
  submit: string;
  /** What the button does, for screen readers, when many buttons on a page have the same text. */
  label?: string;
  busy?: string;
  /** The short message after it worked. */
  done?: string;
  hidden?: Record<string, string | number>;
  /** Asks this question before anything is sent. */
  confirm?: { title: string; text?: string; yes: string };
  tone?: "main" | "accent" | "line" | "danger" | "text";
  /** Empties the form after it worked, for lists where you add many things. */
  reset?: boolean;
  className?: string;
  children?: React.ReactNode;
};

const LOOK = { main: "button", accent: "button button-accent", line: "button button-line", danger: "button button-danger", text: "text-link" };

/** A form for staff around any fields. Without fields it is just a button. */
export function ActionForm({ action, check, submit, label, busy = "Saving", done = "Saved", hidden, confirm, tone = "main", reset, className = "form", children }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const waiting = useRef<FormData>(null);
  // The message is shown here and not after drawing, because the form may be gone from the page by then.
  const run = async (state: FormState, data: FormData) => {
    const next = await action(state, data);
    if (next?.ok) {
      toast(next.message ?? done);
      if (reset) use.form.ref.current?.reset();
    }
    return next;
  };
  const use = useForm<FormState>(run, {}, {
    check: check && CHECKS[check],
    hold: (data) => {
      if (!confirm) return false;
      waiting.current = data;
      dialog.current?.showModal();
      return true;
    },
  });
  const { state, pending, send } = use;
  return (
    <FormFrame use={use} action={undefined} className={className}>
      {hidden && Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      <FormMessage />
      {state.link && <CopyLink link={state.link} />}
      <button type="submit" className={LOOK[tone]} disabled={pending} aria-label={label && `${submit}: ${label}`}>{pending ? busy : submit}</button>
      {confirm && (
        <dialog ref={dialog} className="ask" aria-labelledby={`${id}-ask`}>
          <h2 id={`${id}-ask`}>{confirm.title}</h2>
          {confirm.text && <p>{confirm.text}</p>}
          <div className="form-actions">
            <button type="button" className={LOOK[tone === "danger" ? "danger" : "main"]} onClick={() => { dialog.current?.close(); if (waiting.current) send(waiting.current); }}>{confirm.yes}</button>
            <button type="button" className="button button-line" onClick={() => dialog.current?.close()}>Go back</button>
          </div>
        </dialog>
      )}
    </FormFrame>
  );
}

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy-link">
      <input readOnly value={link} aria-label="Link to send" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="button button-line" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy link"}</button>
    </div>
  );
}

/** Ticks every box with this name in the same form. */
export function CheckAll({ name, label }: { name: string; label: string }) {
  return <input type="checkbox" className="tick-box" aria-label={label} onChange={(e) => e.currentTarget.form?.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((box) => void (box.checked = e.currentTarget.checked))} />;
}
