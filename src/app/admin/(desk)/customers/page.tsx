import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Badge, Empty, Head, Pager, phoneText } from "@/components/admin/parts";
import { formatDate } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { link, one, pageOf, type Params } from "@/lib/query";
import { findCustomers } from "@/server/admin/customers";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Params }) {
  await needStaff("customers", "/admin/customers");
  const q = await searchParams;
  const filter = { search: one(q.q), page: pageOf(q.page) };
  const { rows, total, pages } = await findCustomers(filter);
  return (
    <>
      <Head title="Customers" />
      <Form action="/admin/customers" className="filters-row" key={filter.search}>
        <label className="grow">Search<input name="q" type="search" defaultValue={filter.search} placeholder="Name, phone or email" /></label>
        <button type="submit" className="button">Show</button>
        {filter.search && <Link href="/admin/customers" className="text-link">Clear</Link>}
      </Form>
      {rows.length === 0 ? <Empty>{filter.search ? "No customer matches this search." : "No customers yet. People show here after their first login in the shop."}</Empty> : (
        <table className="table">
          <thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th className="num">Orders</th><th className="num">Bought for</th><th>Since</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td className="main-cell"><Link href={`/admin/customers/${c.id}`} className="row-link">{c.name || "No name yet"}</Link>{c.blockedAt && <> <Badge tone="bad">Blocked</Badge></>}</td>
                <td data-label="Phone">{c.phone ? phoneText(c.phone) : "None"}</td>
                <td data-label="Email" className="cut">{c.email || "None"}</td>
                <td data-label="Orders" className="num">{c.orders}</td>
                <td data-label="Bought for" className="num">{formatPaise(c.spentPaise)}</td>
                <td data-label="Since">{formatDate(c.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager page={filter.page} pages={pages} total={total} href={(page) => link("/admin/customers", { q: filter.search, page })} />
    </>
  );
}
