import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Head, ReturnBadge, Tabs } from "@/components/admin/parts";
import { formatTime } from "@/lib/dates";
import { one, type Params } from "@/lib/query";
import { listReturnsForStaff } from "@/server/admin/returns";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Returns" };

export default async function ReturnsPage({ searchParams }: { searchParams: Params }) {
  await needStaff("returns", "/admin/returns");
  const done = one((await searchParams).view) === "done";
  const rows = await listReturnsForStaff(!done);
  return (
    <>
      <Head title="Returns" note="Open a return to answer it, check the product, and give money or a new piece." />
      <Tabs label="Returns" items={[{ href: "/admin/returns", label: "Open", on: !done }, { href: "/admin/returns?view=done", label: "Finished", on: done }]} />
      {rows.length === 0 ? <Empty>{done ? "No finished returns yet." : "No open returns."}</Empty> : (
        <table className="table">
          <thead><tr><th>Order</th><th>Customer</th><th>Products</th><th>Problem</th><th>Wants</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="main-cell"><Link href={`/admin/orders/${r.number}#return-${r.id}`} className="row-link">{r.number}</Link><small>{formatTime(r.createdAt)}</small></td>
                <td data-label="Customer">{r.name}</td>
                <td data-label="Products"><span>{r.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</span></td>
                <td data-label="Problem">{r.reason}</td>
                <td data-label="Wants">{(r.outcome ?? r.wants) === "refund" ? "Money back" : "New piece"}</td>
                <td data-label="Status"><ReturnBadge status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
