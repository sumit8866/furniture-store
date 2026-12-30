import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "@/components/paper-sheet.css";
import { PrintButton } from "@/components/print-button";
import { brand } from "@/config/brand";
import { formatPaise } from "@/lib/money";
import { getOrderForStaff } from "@/server/admin/orders";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Packing slip" };

export default async function SlipPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  await needStaff("orders", `/admin/orders/${encodeURIComponent(number)}/slip`);
  const order = /^GG[A-Z0-9]{8}$/.test(number) ? await getOrderForStaff(number) : null;
  if (!order) notFound();
  const to = order.shipTo;
  return (
    <main className="sheet-page" id="main">
      <div className="sheet-bar"><a href={`/admin/orders/${order.number}`} className="text-link">Back to the order</a><PrintButton /></div>
      <article className="sheet">
        <header><div><h1>Packing slip</h1><p>Order {order.number}<br />Deliver by {order.deliveryLabel}</p></div><address><b>{brand.name}</b></address></header>
        <div className="sheet-scroll"><table>
          <thead><tr><th>Packed</th><th>Product</th><th>SKU</th><th>Take from</th><th className="num">Pieces</th></tr></thead>
          <tbody>{order.items.map((i) => <tr key={i.id}><td><span className="box" /></td><td>{i.name}</td><td>{i.sku}</td><td>{i.shelves.map((s) => `${s.location}: ${s.quantity}`).join(", ")}</td><td className="num">{i.quantity}</td></tr>)}</tbody>
        </table></div>
        <div className="label">
          <span>Deliver to</span>
          <address><b>{to.name}</b><br />{to.line1}{to.line2 && <><br />{to.line2}</>}<br />{to.city}, {to.state}<br /><span className="pin">{to.pincode}</span><br />Phone {to.phone}</address>
          <span>{order.method === "cod" ? <b>Collect {formatPaise(order.totalPaise)} in cash</b> : "Already paid. Do not collect money."}</span>
          <span>Order {order.number}</span>
        </div>
      </article>
    </main>
  );
}
