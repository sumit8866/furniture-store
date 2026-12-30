"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { login, type LoginState } from "@/actions/account";
import { shop } from "@/config/shop";
import { checkLogin } from "@/lib/shop-forms";
import { Field, FormFrame, FormMessage, useForm } from "./form";

export function LoginForm({ next }: { next: string }) {
  const form = useForm<LoginState>(login, {}, { check: checkLogin });
  const { state, pending } = form;
  return (
    <FormFrame use={form} className="form">
      <input type="hidden" name="next" value={next} />
      {state.email ? <CodeStep key={state.sentAt} state={state} pending={pending} /> : (
        <>
          <Field label="Email" name="email" type="email" autoComplete="email" placeholder="name@example.com" autoFocus />
          <FormMessage />
          <button type="submit" name="step" value="send" className="button" disabled={pending}>{pending ? "Sending" : "Get a code"}</button>
          <p className="form-note">We use your email to log you in and for your orders. <Link href="/pages/privacy">Privacy</Link></p>
        </>
      )}
    </FormFrame>
  );
}

function CodeStep({ state, pending }: { state: LoginState; pending: boolean }) {
  const [wait, setWait] = useState<number>(shop.login.resendSeconds);
  useEffect(() => {
    const timer = setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <input type="hidden" name="email" value={state.email} />
      <p>Enter the code for <b className="cut">{state.email}</b>.{!state.testCode && " It can take a minute. Look in your spam folder too."}</p>
      {state.testCode && <p className="notice"><b>Test mode.</b> No email is sent. Your code is <b className="code">{state.testCode}</b></p>}
      <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="code-input" autoFocus />
      <FormMessage />
      {/* This must stay the first button: the Enter key uses it. */}
      <button type="submit" name="step" value="code" className="button" disabled={pending}>{pending ? "Checking" : "Log in"}</button>
      <div className="form-links">
        <button type="submit" name="step" value="send" className="text-link" disabled={pending || wait > 0}>{wait > 0 ? `Get a new code in ${wait} s` : "Get a new code"}</button>
        <button type="submit" name="step" value="change" className="text-link">Change email</button>
      </div>
    </>
  );
}
