import Link from "next/link";
import { cancelOrder, deliveryFailed, moveOrder, sendOrder } from "@/actions/admin/orders";
import { formatTime } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { DELIVERY_PROBLEMS } from "@/lib/order-status";
import type { StaffOrder } from "@/server/admin/orders";
import { Field, Select } from "../form";
import { ActionForm } from "./action-form";
import { Panel } from "./parts";

/** The one thing to do now for this order. */
export function NextStep({ order, canWork, canCancel }: { order: StaffOrder; canWork: boolean; canCancel: boolean }) {
  const { number, status } = order;
  if (status === "cancelled") return <Panel className="now"><p><b>Cancelled.</b> {order.cancelReason}.</p></Panel>;
  if (status === "delivered") return <Panel className="now"><p><b>Delivered</b>{order.deliveredAt && ` on ${formatTime(order.deliveredAt)}`}. {order.returns.some((r) => r.status === "requested" || r.status === "approved" || r.status === "received") ? "The customer sends something back. See the return below." : order.refunds.some((r) => r.status === "due") ? "Send the refund below." : "Nothing more to do."}</p></Panel>;
  if (status === "awaiting_payment") return <Panel className="now"><p><b>Waiting for the customer to pay.</b> {order.payBy && `Without a payment, the order is cancelled at ${formatTime(order.payBy)} and the products go back on sale.`}</p></Panel>;
  const cash = order.method === "cod";
  const text = {
    placed: "Check the address and the products. Call the customer if something looks wrong.",
    confirmed: "Take the products from the shelves and pack them. The invoice is made when you mark the order as packed.",
    packed: "Give the order to a courier or to your own driver, then write it down here.",
    dispatched: order.arrivedAt ? (cash ? `Check that you have the ${formatPaise(order.totalPaise)} in cash, then finish the order.` : "Finish the order now.") : `${order.deliveryProblem ? "The last try did not work. Agree on a day with the customer and try again." : "The order is on the way."}${cash ? ` Collect ${formatPaise(order.totalPaise)} in cash.` : ""}`,
  }[status];
  return (
    <Panel title="Next step" className="now">
      {status === "dispatched" && (order.arrivedAt ? <p className="notice notice-good flat"><b>The customer confirmed the delivery</b> on {formatTime(order.arrivedAt)}.</p> : <p className="soft">The customer has not confirmed the delivery yet. They can do it on their order page.</p>)}
      <p>{text}</p>
      {!canWork ? <p className="soft">The warehouse does this step.</p> : (
        <>
          {status === "placed" && <ActionForm action={moveOrder} submit="Confirm order" done="Order confirmed" tone="accent" hidden={{ number, from: status }} />}
          {status === "confirmed" && (
            <>
              <p><Link href={`/admin/orders/${number}/slip`} className="text-link">Print the packing slip</Link></p>
              <ActionForm action={moveOrder} submit="Mark as packed" done="Order packed. The invoice is ready." tone="accent" hidden={{ number, from: status }} />
            </>
          )}
          {status === "packed" && (
            <ActionForm action={sendOrder} check="sendOrder" submit="Send out" done="Order is on the way" tone="accent" hidden={{ number }}>
              <div className="cols">
                <Field label="Courier or driver" name="courier" maxLength={60} />
                <Field label="Tracking number (optional)" name="trackingNumber" maxLength={60} />
              </div>
              <Field label="Tracking link (optional)" name="trackingUrl" type="url" inputMode="url" placeholder="https://" hint="The customer sees all three." />
            </ActionForm>
          )}
          {status === "dispatched" && (
            <>
              <ActionForm action={moveOrder} submit={cash ? `Delivered, ${formatPaise(order.totalPaise)} collected` : "Mark as delivered"} done="Order delivered" tone="accent" hidden={{ number, from: status }} confirm={{ title: order.arrivedAt ? "Finish this order?" : "The customer has not confirmed yet. Is it really delivered?", text: cash ? `This also writes down that ${formatPaise(order.totalPaise)} was paid in cash.` : "The customer can ask for a return from now on.", yes: "Yes, delivered" }} />
              <details className="more" data-close>
                <summary>It could not be delivered</summary>
                <ActionForm action={deliveryFailed} check="deliveryFailed" submit="Save" done="Saved" tone="line" hidden={{ number }} reset>
                  <div className="cols">
                    <Select label="What went wrong?" name="problem" defaultValue=""><option value="" disabled>Choose what went wrong</option>{DELIVERY_PROBLEMS.map((p) => <option key={p}>{p}</option>)}</Select>
                    <Field label="New delivery day (optional)" name="newDay" type="date" />
                  </div>
                </ActionForm>
              </details>
              {canCancel && (
                <details className="more">
                  <summary>The products came back to us</summary>
                  <ActionForm action={cancelOrder} check="cancelOrder" submit="Cancel order" done="Order cancelled" tone="danger" hidden={{ number, cameBack: "yes", reason: "We cannot deliver to this address" }} confirm={{ title: "Are all products back in the warehouse?", text: `The order is cancelled and the products go back on sale.${order.leftPaise > 0 ? ` ${formatPaise(order.leftPaise)} is marked for refund.` : ""}`, yes: "Yes, cancel order" }}>
                    <p className="soft">Use this only when every piece is back and checked.</p>
                  </ActionForm>
                </details>
              )}
            </>
          )}
        </>
      )}
    </Panel>
  );
}
