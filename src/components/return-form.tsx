"use client";

import Link from "next/link";
import { askReturn } from "@/actions/orders";
import { checkReturn } from "@/lib/shop-forms";
import { FormFrame, FormMessage, useForm } from "./form";
import { ReturnFields } from "./return-fields";

export function ReturnForm({ number, until, items }: { number: string; until: string; items: { id: number; name: string; returnable: number }[] }) {
  const form = useForm(askReturn, {}, { check: checkReturn });
  const { pending } = form;
  return (
    <details className="fold cancel">
      <summary>Return or replace a product</summary>
        <FormFrame use={form} className="form">
          <p>You can ask until {until}. We look at your request and call you to plan the pickup. <Link href="/pages/returns" className="text-link">Read the return rules</Link></p>
          <input type="hidden" name="number" value={number} />
          <ReturnFields items={items} />
          <FormMessage />
          <button type="submit" className="button" disabled={pending}>{pending ? "Sending" : "Ask for a return"}</button>
        </FormFrame>
    </details>
  );
}
