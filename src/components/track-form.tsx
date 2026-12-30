"use client";

import { trackOrder, type TrackState } from "@/actions/orders";
import { STATUS_TEXT } from "@/lib/order-status";
import { checkTrack } from "@/lib/shop-forms";
import { Courier } from "./courier";
import { Field, FormFrame, FormMessage, useForm } from "./form";
import { OrderSteps } from "./order-steps";

export function TrackForm() {
  const form = useForm<TrackState>(trackOrder, {}, { check: checkTrack });
  const { state, pending } = form;
  const order = state.order;
  return (
    <>
      <FormFrame use={form} className="form">
        <Field label="Order number" name="number" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="GG7K2M9QXA" />
        <Field label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" />
        <FormMessage />
        <button type="submit" className="button" disabled={pending}>{pending ? "Looking" : "Track order"}</button>
      </FormFrame>
      {order && (
        <section className="track-result" aria-live="polite">
          <h2>{order.number}: {STATUS_TEXT[order.status].toLowerCase()}</h2>
          <p className="soft">Going to {order.city}. {order.status === "dispatched" && <Courier order={order} />}</p>
          {order.status !== "cancelled" && order.status !== "awaiting_payment" && <OrderSteps status={order.status} events={order.events} deliveryLabel={order.deliveryLabel} />}
        </section>
      )}
    </>
  );
}
