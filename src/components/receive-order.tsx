"use client";

import { receiveOrder } from "@/actions/orders";
import { FormFrame, FormMessage, useForm } from "./form";

/** The customer says that the order arrived. The store then finishes the order. */
export function ReceiveOrder({ number, cash }: { number: string; cash: string | null }) {
  const form = useForm(receiveOrder, {});
  const { pending } = form;
  return (
    <section className="receive" aria-labelledby="receive">
      <h2 id="receive">Did your order arrive?</h2>
      <p>Press the button when you have all products{cash && ` and paid ${cash} in cash`}. This tells the store that the delivery is complete.</p>
      <FormFrame use={form}>
        <input type="hidden" name="number" value={number} />
        <FormMessage />
        <button type="submit" className="button button-accent" disabled={pending}>{pending ? "Saving" : "Yes, I got my order"}</button>
      </FormFrame>
    </section>
  );
}
