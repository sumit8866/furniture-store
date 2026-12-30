import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setBlocked } from "@/actions/admin/store";
import { AddressText } from "@/components/address-text";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Empty, Head, OrderBadge, Panel, Phone, phoneText } from "@/components/admin/parts";
import { formatDate, formatTime } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { idOf } from "@/lib/query";
import { can } from "@/lib/staff";
import { getCustomerForStaff } from "@/server/admin/customers";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff("customers", `/admin/customers/${encodeURIComponent(id)}`);
  const number = idOf(id);
  const c = number ? await getCustomerForStaff(number) : null;
  if (!c) notFound();
  const name = c.name || c.email || phoneText(c.phone);
  return (
    <>
      <Head title={name} back={["/admin/customers", "Customers"]} note={`Customer since ${formatDate(c.createdAt)}`}>{c.blockedAt && <Badge tone="bad">Blocked</Badge>}</Head>
      <div className="split">
        <div className="stack">
          {c.orders.length === 0 ? <Empty>No orders yet.</Empty> : (
            <table className="table">
              <thead><tr><th>Order</th><th>Date</th><th className="num">Total</th><th>Status</th></tr></thead>
              <tbody>{c.orders.map((o) => <tr key={o.number}><td className="main-cell">{can(staff, "orders") ? <Link href={`/admin/orders/${o.number}`} className="row-link">{o.number}</Link> : o.number}</td><td data-label="Date">{formatTime(o.createdAt)}</td><td data-label="Total" className="num">{formatPaise(o.totalPaise)}</td><td data-label="Status"><OrderBadge status={o.status} /></td></tr>)}</tbody>
            </table>
          )}
        </div>
        <aside className="stack">
          <Panel title="Contact"><p>{c.phone ? <Phone number={c.phone} /> : <span className="soft">No phone</span>}</p><p className="cut">{c.email || <span className="soft">No email</span>}</p></Panel>
          <Panel title="Saved addresses">{c.addresses.length === 0 ? <p className="soft">None</p> : <ul className="stack">{c.addresses.map((a) => <li key={a.id}><AddressText address={a} kind={a.kind} /></li>)}</ul>}</Panel>
          <Panel>
            {c.blockedAt ? <ActionForm action={setBlocked} submit="Let this customer buy again" done="Customer unblocked" tone="line" hidden={{ id: c.id, blocked: "no" }} /> : (
              <ActionForm action={setBlocked} submit="Block this customer" done="Customer blocked" tone="danger" hidden={{ id: c.id, blocked: "yes" }} confirm={{ title: `Block ${name}?`, text: "They are logged out and cannot log in or order. Open orders stay as they are. You can undo this.", yes: "Block" }} />
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
