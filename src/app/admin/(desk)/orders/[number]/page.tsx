import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addNote, cancelOrder, changeAddress, giveBack, startReturn } from "@/actions/admin/orders";
import { AddressText } from "@/components/address-text";
import { ActionForm } from "@/components/admin/action-form";
import { NextStep } from "@/components/admin/next-step";
import { Head, OrderBadge, Panel, Phone } from "@/components/admin/parts";
import { RefundRow } from "@/components/admin/refund-row";
import { ReturnCard } from "@/components/admin/return-card";
import { Field, Select, TextArea } from "@/components/form";
import { ProductImage } from "@/components/product-image";
import { ReturnFields } from "@/components/return-fields";
import { Summary } from "@/components/summary";
import { formatDate, formatTime } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { STAFF_CANCEL_REASONS, STATUS_TEXT } from "@/lib/order-status";
import { can } from "@/lib/staff";
import { getOrderForStaff } from "@/server/admin/orders";
import { listLocations } from "@/server/admin/returns";
import { isTestMode } from "@/server/secrets";
import { needStaff } from "@/server/staff";

type Props = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number } = await params;
  return { title: /^GG[A-Z0-9]{8}$/.test(number) ? `Order ${number}` : "Order" };
}

const GATEWAY: Record<string, string> = { test: "Test payment", cash: "Cash" };
const PAYMENT = { created: "Started, not finished", paid: "Paid", failed: "Failed" };

export default async function StaffOrderPage({ params }: Props) {
  const { number } = await params;
  const staff = await needStaff("orders", `/admin/orders/${encodeURIComponent(number)}`);
  const order = /^GG[A-Z0-9]{8}$/.test(number) ? await getOrderForStaff(number) : null;
  if (!order) notFound();
  const places = order.returns.some((r) => r.status === "approved") ? await listLocations() : [];
  const beforePacking = ["awaiting_payment", "placed", "confirmed"].includes(order.status);
  const canCancel = can(staff, "orders.cancel") && ["awaiting_payment", "placed", "confirmed", "packed"].includes(order.status);
  const canReturn = can(staff, "orders.cancel") && order.status === "delivered" && order.items.some((i) => i.returnable > 0);

  return (
    <>
      <Head title={`Order ${order.number}`} back={["/admin/orders", "Orders"]} note={<>{formatTime(order.createdAt)}, {order.method === "cod" ? "cash on delivery" : "paid online"}</>}><OrderBadge status={order.status} /></Head>
      <div className="split">
        <div className="stack">
          <NextStep order={order} canWork={can(staff, "orders.work")} canCancel={can(staff, "orders.cancel")} />

          {order.returns.map((r) => <ReturnCard key={r.id} order={order} item={r} places={places} canWork={can(staff, "returns")} />)}

          <Panel title="Products">
            <ul className="mini-lines mini-large">
              {order.items.map((i) => (
                <li key={i.id}>
                  <ProductImage src={i.image} alt="" sizes="80px" />
                  <span>
                    {i.quantity} × {i.name}
                    <small>{i.sku}, {formatPaise(i.pricePaise)} each{i.years > 0 && `, +${i.years} ${i.years === 1 ? "year" : "years"} warranty for ${formatPaise(i.warrantyPaise)} each`}</small>
                    {["placed", "confirmed", "packed"].includes(order.status) && i.shelves.length > 0 && <small>Take from {i.shelves.map((s) => `${s.location}: ${s.quantity}`).join(", ")}</small>}
                  </span>
                </li>
              ))}
            </ul>
            <div className="narrow-sum"><Summary totals={order} couponCode={order.couponCode} /></div>
          </Panel>

          <Panel title="Payments and refunds">
            {order.payments.length === 0 && order.refunds.length === 0 && <p className="soft">{order.method === "cod" ? "The courier collects the cash." : "No payment yet."}</p>}
            {order.payments.length > 0 && (
              <ul className="rows">{order.payments.map((p) => <li key={p.id}><span>{GATEWAY[p.gateway] ?? p.gateway}: {PAYMENT[p.status].toLowerCase()}<small>{formatTime(p.updatedAt)}</small></span><b>{formatPaise(p.amountPaise)}</b></li>)}</ul>
            )}
            {order.refunds.length > 0 && <><h3>Money to give back</h3><ul className="rows">{order.refunds.map((r) => <RefundRow key={r.id} refund={r} method={order.method} canSend={can(staff, "refunds")} isTest={isTestMode()} />)}</ul></>}
            {can(staff, "refunds") && order.status !== "cancelled" && order.leftPaise > 0 && (
              <details className="more" data-close>
                <summary>Give some money back</summary>
                <ActionForm action={giveBack} check="giveBack" submit="Add this refund" done="Refund added. Now send the money." hidden={{ number: order.number }} reset>
                  <p className="soft">Use this when the customer keeps the products, for example after a small scratch or a late delivery. Up to {formatPaise(order.leftPaise)}.</p>
                  <div className="cols">
                    <Field label="Amount in rupees" name="amountPaise" inputMode="decimal" />
                    <Field label="Reason" name="reason" maxLength={120} hint="The customer sees this." />
                  </div>
                </ActionForm>
              </details>
            )}
          </Panel>

          {canReturn && (
            <Panel title="Returns">
              <details className="more" data-close>
                <summary>Start a return for the customer</summary>
                <ActionForm action={startReturn} check="startReturn" submit="Start the return" done="Return started" hidden={{ number: order.number }} reset><ReturnFields items={order.items} /></ActionForm>
              </details>
            </Panel>
          )}

          <Panel title="Notes for staff">
            {order.notes.length > 0 && <ul className="rows">{order.notes.map((n) => <li key={n.id}><span>{n.text}<small>{n.staffName}, {formatTime(n.createdAt)}</small></span></li>)}</ul>}
            <ActionForm action={addNote} check="addNote" submit="Add note" done="Note added" tone="line" hidden={{ number: order.number }} reset><TextArea label="New note" name="text" rows={2} maxLength={500} hint="Customers never see notes." /></ActionForm>
          </Panel>
        </div>

        <aside className="stack">
          <Panel title="Customer">
            <p>{can(staff, "customers") ? <Link href={`/admin/customers/${order.customer.id}`} className="text-link">{order.customer.name || "No name yet"}</Link> : <b>{order.customer.name || "No name yet"}</b>}{order.customer.blockedAt && <span className="warn"> Blocked</span>}</p>
            <p><Phone number={order.customer.phone || order.shipTo.phone} /></p>
            {order.customer.email && <p className="cut">{order.customer.email}</p>}
            <p className="soft">{order.customer.ordersBefore === 0 ? "First order" : `${order.customer.ordersBefore} ${order.customer.ordersBefore === 1 ? "order" : "orders"} before this one`}</p>
          </Panel>

          <Panel title="Delivery">
            <p><b>By {order.deliveryLabel}</b></p>
            <AddressText address={order.shipTo} />
            {order.courier && <p>{order.courier}{order.trackingNumber && `, ${order.trackingNumber}`}{order.trackingUrl && <> <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-link">Track</a></>}</p>}
            {order.deliveryTries > 0 && <p className="warn">{order.deliveryTries} failed {order.deliveryTries === 1 ? "try" : "tries"}{order.deliveryProblem && `. Last: ${order.deliveryProblem.toLowerCase()}`}.</p>}
            {beforePacking && can(staff, "orders.cancel") && (
              <details className="more">
                <summary>Correct the address</summary>
                <ActionForm action={changeAddress} check="changeAddress" submit="Save address" done="Address saved" tone="line" hidden={{ number: order.number }}>
                  <Field label="Name" name="name" defaultValue={order.shipTo.name} />
                  <Field label="Phone" name="phone" type="tel" defaultValue={order.shipTo.phone} />
                  <Field label="House and building" name="line1" defaultValue={order.shipTo.line1} />
                  <Field label="Street and area" name="line2" defaultValue={order.shipTo.line2} hint="The pincode sets the price and the date. For another pincode, cancel and order again." />
                </ActionForm>
              </details>
            )}
          </Panel>

          <Panel title="Papers">
            <ul className="links">
              {order.papers.map((p) => <li key={p.id}><Link href={`/admin/papers/${p.number}`} className="text-link">{p.kind === "invoice" ? "Invoice" : "Credit note"} {p.number}</Link><small>{formatDate(p.issuedAt)}, {formatPaise(p.totalPaise)}</small></li>)}
              {["confirmed", "packed", "dispatched"].includes(order.status) && <li><Link href={`/admin/orders/${order.number}/slip`} className="text-link">Packing slip and address label</Link></li>}
            </ul>
            {order.papers.length === 0 && <p className="soft">The invoice is made when the order is packed.</p>}
          </Panel>

          <Panel title="What happened">
            <ol className="events">{order.events.map((e, i) => <li key={i}><b>{STATUS_TEXT[e.status]}</b>{e.note && <span>{e.note}</span>}<small>{formatTime(e.createdAt)}</small></li>)}</ol>
          </Panel>

          {canCancel && (
            <Panel>
              <details className="more">
                <summary>Cancel this order</summary>
                <ActionForm action={cancelOrder} check="cancelOrder" submit="Cancel order" done="Order cancelled" tone="danger" hidden={{ number: order.number }} confirm={{ title: `Cancel order ${order.number}?`, text: `The products go back on sale.${order.leftPaise > 0 ? ` ${formatPaise(order.leftPaise)} is marked for refund.` : ""} This cannot be undone.`, yes: "Cancel order" }}>
                  <Select label="Reason" name="reason" defaultValue="" hint="The customer sees this."><option value="" disabled>Choose a reason</option>{STAFF_CANCEL_REASONS.map((r) => <option key={r}>{r}</option>)}</Select>
                </ActionForm>
              </details>
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
