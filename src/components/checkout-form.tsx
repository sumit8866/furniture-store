"use client";

import Link from "next/link";
import { useState } from "react";
import { placeOrder } from "@/actions/orders";
import { formatPaise } from "@/lib/money";
import { FormFrame, FormMessage, useForm } from "./form";

export function PayForm({ addressId, totalPaise, checkoutKey, online, cash, cashLimitPaise }: { addressId: number; totalPaise: number; checkoutKey: string; online: boolean; cash: boolean; cashLimitPaise: number }) {
  const form = useForm(placeOrder, {});
  const { pending } = form;
  const cashAllowed = cash && totalPaise <= cashLimitPaise;
  const [picked, setPicked] = useState<"online" | "cod">("online");
  const method = !online ? "cod" : !cashAllowed ? "online" : picked;
  const possible = online || cashAllowed;
  return (
    <FormFrame use={form} className="form">
      <input type="hidden" name="address" value={addressId} />
      <input type="hidden" name="total" value={totalPaise} />
      <input type="hidden" name="key" value={checkoutKey} />
      <fieldset className="methods">
        <legend className="sr-only">How do you want to pay?</legend>
        <label data-off={!online}>
          <input type="radio" name="method" value="online" checked={method === "online"} disabled={!online} onChange={() => setPicked("online")} />
          <span><b>Pay online</b>{online ? "Test payment. No real money is used." : "Not possible right now"}</span>
        </label>
        <label data-off={!cashAllowed}>
          <input type="radio" name="method" value="cod" checked={method === "cod"} disabled={!cashAllowed} onChange={() => setPicked("cod")} />
          <span><b>Cash on delivery</b>{cashAllowed ? "Pay when it arrives at your home" : cash ? `Only for orders up to ${formatPaise(cashLimitPaise)}` : "Not possible right now"}</span>
        </label>
      </fieldset>
      <FormMessage />
      <button type="submit" className="button button-accent" disabled={pending || !possible}>{pending ? "Placing your order" : method === "cod" ? `Place order for ${formatPaise(totalPaise)}` : `Continue to pay ${formatPaise(totalPaise)}`}</button>
      <p className="form-note">With your order you accept the <Link href="/pages/terms" target="_blank">terms of use</Link> and the <Link href="/pages/returns" target="_blank">return rules</Link>.</p>
    </FormFrame>
  );
}
