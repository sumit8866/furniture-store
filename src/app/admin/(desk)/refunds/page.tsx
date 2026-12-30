import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Head, phoneText, Tabs } from "@/components/admin/parts";
import { RefundRow } from "@/components/admin/refund-row";
import { formatPaise } from "@/lib/money";
import { one, type Params } from "@/lib/query";
import { listRefunds } from "@/server/admin/returns";
import { isTestMode } from "@/server/secrets";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Refunds" };

export default async function RefundsPage({ searchParams }: { searchParams: Params }) {
  await needStaff("refunds", "/admin/refunds");
  const sent = one((await searchParams).view) === "sent";
  const rows = await listRefunds(sent ? "sent" : "due");
  const total = rows.reduce((n, r) => n + r.amountPaise, 0);
  return (
    <>
      <Head title="Refunds" note={!sent && rows.length > 0 ? `${formatPaise(total)} waits to go back to customers.` : "Money that goes back to customers."} />
      <Tabs label="Refunds" items={[{ href: "/admin/refunds", label: "To send", on: !sent }, { href: "/admin/refunds?view=sent", label: "Sent", on: sent }]} />
      {rows.length === 0 ? <Empty>{sent ? "No refunds sent yet." : "No refunds to send."}</Empty> : (
        <ul className="rows panel">
          {rows.map((r) => (
            <RefundRow key={r.id} refund={r} method={r.method} canSend isTest={isTestMode()}>
              <Link href={`/admin/orders/${r.number}`} className="row-link">{r.number}</Link> {r.name}, {phoneText(r.phone)}<br />
            </RefundRow>
          ))}
        </ul>
      )}
    </>
  );
}
