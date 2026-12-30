"use client";

import { useEffect, useState } from "react";
import { payTest } from "@/actions/orders";
import { formatPaise } from "@/lib/money";
import { FormFrame, FormMessage, useForm } from "./form";

export function TestPay({ number, totalPaise, secondsLeft }: { number: string; totalPaise: number; secondsLeft: number }) {
  const form = useForm(payTest, {});
  const { pending } = form;
  const [left, setLeft] = useState(secondsLeft);
  useEffect(() => {
    const end = Date.now() + secondsLeft * 1000;
    const timer = setInterval(() => setLeft(Math.round((end - Date.now()) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  if (left <= 0) return <p className="notice">The time to pay has ended. Go back to the cart and place the order again.</p>;
  return (
    <FormFrame use={form} className="form pay-box">
      <input type="hidden" name="number" value={number} />
      <p>We hold your products for <b className="clock">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b></p>
      <FormMessage />
      <button type="submit" name="result" value="paid" className="button button-accent" disabled={pending}>{pending ? "Working" : `Pay ${formatPaise(totalPaise)} (test)`}</button>
      <button type="submit" name="result" value="failed" className="button button-line" disabled={pending}>Pretend the payment fails</button>
    </FormFrame>
  );
}
