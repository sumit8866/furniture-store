import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { moveMany } from "@/actions/admin/orders";
import { ActionForm, CheckAll } from "@/components/admin/action-form";
import { Badge, Empty, Head, OrderBadge, Pager, phoneText, Tabs } from "@/components/admin/parts";
import { formatTime } from "@/lib/dates";
import { formatDay } from "@/lib/delivery";
import { formatPaise } from "@/lib/money";
import { dayOf, link, one, pageOf, pick, type Params } from "@/lib/query";
import { can } from "@/lib/staff";
import { countOrders, findOrders, ORDER_VIEWS, type OrderView } from "@/server/admin/orders";
import { DateInput } from "@/components/pickers";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Orders" };

const LABELS: Record<OrderView, string> = { placed: "To confirm", confirmed: "To pack", packed: "To send", dispatched: "On the way", problem: "Late or failed", delivered: "Delivered", cancelled: "Cancelled", awaiting_payment: "Not paid", all: "All" };
const ORDER: OrderView[] = ["placed", "confirmed", "packed", "dispatched", "problem", "delivered", "cancelled", "awaiting_payment", "all"];

export default async function OrdersPage({ searchParams }: { searchParams: Params }) {
  const staff = await needStaff("orders", "/admin/orders");
  const q = await searchParams;
  const search = one(q.q);
  const view = pick(q.view, ORDER_VIEWS, search ? "all" : "placed");
  const filter = { view, search, from: dayOf(q.from), to: dayOf(q.to), page: pageOf(q.page) };
  const [{ rows, total, pages }, counts] = await Promise.all([findOrders(filter), countOrders()]);
  const params = { q: search, from: filter.from, to: filter.to };
  const step = view === "placed" || view === "confirmed" ? view : null;
  const canMove = step !== null && can(staff, "orders.work") && rows.length > 0;

  const table = (
    <table className="table">
      <thead>
        <tr>
          {canMove && <th className="tick-cell"><CheckAll name="number" label="Choose all orders on this page" /></th>}
          <th>Order</th><th>Customer</th><th className="num">Pieces</th><th className="num">Total</th><th>Deliver by</th><th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((o) => (
          <tr key={o.number}>
            {canMove && <td className="tick-cell"><input type="checkbox" className="tick-box" name="number" value={o.number} aria-label={`Choose order ${o.number}`} /></td>}
            <td className="main-cell"><Link href={`/admin/orders/${o.number}`} className="row-link">{o.number}</Link><small>{formatTime(o.createdAt)}</small></td>
            <td data-label="Customer"><span>{o.name}<small>{o.city}, {phoneText(o.phone)}</small></span></td>
            <td data-label="Pieces" className="num">{o.pieces}</td>
            <td data-label="Total" className="num"><span>{formatPaise(o.totalPaise)}<small>{o.method === "cod" ? "Cash" : "Online"}</small></span></td>
            <td data-label="Deliver by"><span>{formatDay(o.deliveryDay)}{(o.isLate || (o.deliveryProblem && o.status === "dispatched")) && <small className="warn">{o.isLate ? "Late" : o.deliveryProblem}</small>}</span></td>
            <td data-label="Status">{o.status === "awaiting_payment" ? <Badge tone="off">Not paid</Badge> : <span><OrderBadge status={o.status} />{o.arrived && <small className="good">Customer got it</small>}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <>
      <Head title="Orders"><a className="button button-line" href={link("/admin/files/orders", { view, ...params })}>Download for Excel</a></Head>
      <Tabs label="Order steps" items={ORDER.map((v) => ({ href: link("/admin/orders", { view: v }), label: LABELS[v], count: ["delivered", "cancelled", "all"].includes(v) ? undefined : counts[v], on: v === view }))} />
      <Form action="/admin/orders" className="filters-row" key={JSON.stringify(filter)}>
        <input type="hidden" name="view" value={search ? "all" : view} />
        <label className="grow">Search<input name="q" type="search" defaultValue={search} placeholder="Order number, name or phone" /></label>
        <label>From<DateInput label="From" name="from" period={["from", "to"]} defaultValue={filter.from ?? ""} /></label>
        <label>To<DateInput label="To" name="to" period={["from", "to"]} defaultValue={filter.to ?? ""} /></label>
        <button type="submit" className="button">Show</button>
        {(search || filter.from || filter.to) && <Link href={link("/admin/orders", { view })} className="text-link">Clear</Link>}
      </Form>
      {rows.length === 0 ? <Empty>{search || filter.from || filter.to ? "No order matches this search." : view === "placed" ? "No new orders. Orders show here as soon as a customer buys." : "No orders in this step."}</Empty> : canMove ? (
        <ActionForm action={moveMany} check="moveMany" className="bulk" hidden={{ from: step }} submit={step === "placed" ? "Confirm chosen orders" : "Mark chosen orders as packed"} tone="line" reset>{table}</ActionForm>
      ) : table}
      <Pager page={filter.page} pages={pages} total={total} href={(page) => link("/admin/orders", { view, ...params, page })} />
    </>
  );
}
