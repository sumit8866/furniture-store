import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddressText } from "@/components/address-text";
import { CancelOrder } from "@/components/cancel-order";
import { Courier } from "@/components/courier";
import { Icon } from "@/components/icons";
import { OrderSteps } from "@/components/order-steps";
import { ReceiveOrder } from "@/components/receive-order";
import { ReturnForm } from "@/components/return-form";
import { SayWhen } from "@/components/say-when";
import { ProductImage } from "@/components/product-image";
import { Summary } from "@/components/summary";
import { formatDate, formatTime } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { RETURN_TEXT, STATUS_TEXT } from "@/lib/order-status";
import { getOrder } from "@/server/services/orders";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Order", robots: { index: false } };

type Props = { params: Promise<{ number: string }>; searchParams: Promise<{ new?: string }> };

export default async function OrderPage({ params, searchParams }: Props) {
  const { number } = await params;
  const customer = await needCustomer(`/account/orders/${encodeURIComponent(number)}`);
  const order = /^GG[A-Z0-9]{8}$/.test(number) ? await getOrder(customer.id, number) : null;
  if (!order) notFound();
  const isNew = (await searchParams).new === "1" && order.status === "placed";

  return (
    <>
      {isNew ? (
        <div className="thanks"><Icon name="check" size={34} /><div><h1>Thank you, your order is placed</h1><p>It arrives by {order.deliveryLabel}. Your order number is <b>{order.number}</b>.</p></div></div>
      ) : (
        <><h1>Order {order.number}</h1><p className="soft">Placed on {formatTime(order.createdAt)}</p></>
      )}

      {order.status === "awaiting_payment" && <p className="notice">This order is waiting for payment. <Link href={`/pay/${order.number}`} className="text-link">Pay {formatPaise(order.totalPaise)}</Link></p>}
      {order.status === "cancelled" && (
        <p className="notice">
          <b>{STATUS_TEXT.cancelled}.</b> {order.cancelReason}.{" "}
          {order.refunds.length === 0 && "No money was taken."}
        </p>
      )}
      {order.status !== "cancelled" && order.status !== "awaiting_payment" && <OrderSteps status={order.status} events={order.events} deliveryLabel={order.deliveryLabel} />}
      {order.status === "dispatched" && order.arrivedAt && <p className="notice notice-good"><b>Thank you. You confirmed the delivery on {formatTime(order.arrivedAt)}.</b> The store finishes your order now.</p>}
      {order.status === "dispatched" && !order.arrivedAt && (
        <p className="notice">
          {order.deliveryProblem && <><b>We could not deliver your order: {order.deliveryProblem.toLowerCase()}.</b> We try again by {order.deliveryLabel}. </>}
          <Courier order={order} />
        </p>
      )}
      {order.status === "dispatched" && !order.arrivedAt && <ReceiveOrder number={order.number} cash={order.method === "cod" ? formatPaise(order.totalPaise) : null} />}

      {(order.refunds.length > 0 || order.returns.length > 0) && (
        <section className="order-extra" aria-label="Returns and refunds">
          {order.returns.map((r) => (
            <div key={r.id}>
              <h2>Return: {RETURN_TEXT[r.status].toLowerCase()}</h2>
              <p>{r.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}. {r.reason}. {r.outcome === "replacement" ? `We sent a new piece with ${r.courier}${r.trackingNumber && `, tracking number ${r.trackingNumber}`}.` : r.outcome === "refund" ? "We give the money back." : r.status === "refused" ? "" : `You asked for ${r.wants === "refund" ? "the money back" : "a new piece"}.`}</p>
              {r.answer && <p><b>From the store:</b> {r.answer}</p>}
            </div>
          ))}
          {order.refunds.map((r) => (
            <p key={r.id}><b>{r.status === "sent" ? "We sent back" : "We will send back"} {formatPaise(r.amountPaise)}.</b> {r.reason}.{r.status === "sent" && r.sentAt ? ` Sent on ${formatDate(r.sentAt)}, reference ${r.reference}.` : order.method === "cod" ? " We call you for your UPI or bank details." : " It goes to the account you paid from."}</p>
          ))}
        </section>
      )}

      <div className="order-grid">
        <section aria-labelledby="items">
          <h2 id="items">Products</h2>
          <ul className="mini-lines mini-large">
            {order.items.map((i) => (
              <li key={i.id}>
                <ProductImage src={i.image} alt="" sizes="80px" />
                <span><Link href={`/product/${i.slug}`}>{i.name}</Link><small>{i.quantity} {i.quantity === 1 ? "piece" : "pieces"}, {formatPaise(i.pricePaise)} each{i.years > 0 && `. +${i.years} ${i.years === 1 ? "year" : "years"} warranty, ${formatPaise(i.warrantyPaise)} each`}</small></span>
              </li>
            ))}
          </ul>
          <h2>Delivery address</h2>
          <AddressText address={order.shipTo} />
        </section>
        <section aria-labelledby="price">
          <h2 id="price">Price</h2>
          <Summary totals={order} couponCode={order.couponCode} />
          <p className="soft">{order.method === "cod" ? (order.paidAt ? `Paid in cash on ${formatTime(order.paidAt)}` : "Cash on delivery") : order.paidAt ? `Paid online on ${formatTime(order.paidAt)} (test payment)` : "Online payment, not paid"}</p>
          {order.papers.length > 0 && <ul>{order.papers.map((p) => <li key={p.number}><a className="text-link" href={`/account/orders/${order.number}/invoice${p.kind === "invoice" ? "" : `?paper=${p.number}`}`}>{p.kind === "invoice" ? "Invoice" : "Credit note"} {p.number}</a></li>)}</ul>}
        </section>
      </div>
      <SayWhen count={order.returns.length} text="Your request is sent" />
      <SayWhen count={order.arrivedAt ? 1 : 0} text="Thank you, the store knows it arrived" />
      <SayWhen count={order.status === "cancelled" ? 1 : 0} text="Your order is cancelled" />
      {order.status === "delivered" && <p><Link href="/account/reviews" className="text-link">Write a review of your products</Link></p>}
      {order.returnBy && order.items.some((i) => i.returnable > 0) && <ReturnForm key={order.returns.length} number={order.number} until={formatDate(order.returnBy)} items={order.items.map(({ id, name, returnable }) => ({ id, name, returnable }))} />}
      {order.canCancel && order.status !== "awaiting_payment" && <CancelOrder number={order.number} paid={order.paidAt !== null} />}
    </>
  );
}
