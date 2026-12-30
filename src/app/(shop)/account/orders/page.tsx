import type { Metadata } from "next";
import Link from "next/link";
import { ProductImage } from "@/components/product-image";
import { formatDate } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { STATUS_TEXT } from "@/lib/order-status";
import { listOrders } from "@/server/services/orders";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Orders", robots: { index: false } };

export default async function OrdersPage() {
  const customer = await needCustomer("/account/orders");
  const orders = await listOrders(customer.id);
  return (
    <>
      <h1>Orders</h1>
      {orders.length === 0 && (
        <div className="empty"><h2>No orders yet</h2><p>Your orders will show here, with their delivery dates.</p><Link href="/collection/best-sellers" className="button">Shop bestsellers</Link></div>
      )}
      <ul className="order-list">
        {orders.map((o) => {
          const pieces = o.items.reduce((n, i) => n + i.quantity, 0);
          return (
            <li key={o.number}>
              <div className="order-pictures">{o.items.slice(0, 3).map((i, n) => <ProductImage key={n} src={i.image} alt="" sizes="80px" />)}</div>
              <div>
                <h2><Link href={`/account/orders/${o.number}`} className="card-link">{o.items[0]!.name}{o.items.length > 1 && ` and ${o.items.length - 1} more`}</Link></h2>
                <p className="soft">{o.number}, {formatDate(o.createdAt)}. {pieces} {pieces === 1 ? "piece" : "pieces"}, {formatPaise(o.totalPaise)}.</p>
                <p className="status" data-status={o.status}>{STATUS_TEXT[o.status]}{["placed", "confirmed", "packed", "dispatched"].includes(o.status) && <span>Arrives by {o.deliveryLabel}</span>}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
