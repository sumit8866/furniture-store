"use client";

import { cancelOrder } from "@/actions/orders";
import { CANCEL_REASONS } from "@/lib/order-status";
import { checkCancel } from "@/lib/shop-forms";
import { FormFrame, FormMessage, Select, useForm } from "./form";

export function CancelOrder({ number, paid }: { number: string; paid: boolean }) {
  const form = useForm(cancelOrder, {}, { check: checkCancel });
  const { pending } = form;
  return (
    <details className="fold cancel">
      <summary>Cancel this order</summary>
      <FormFrame use={form} className="form">
        <p>You can cancel until the order leaves our warehouse.{paid && " We send the money back to the account you paid from."}</p>
        <input type="hidden" name="number" value={number} />
        <Select label="Why do you want to cancel?" name="reason" defaultValue="">
          <option value="" disabled>Choose a reason</option>
          {CANCEL_REASONS.map((r) => <option key={r}>{r}</option>)}
        </Select>
        <FormMessage />
        <button type="submit" className="button" disabled={pending}>{pending ? "Cancelling" : "Cancel order"}</button>
      </FormFrame>
    </details>
  );
}
