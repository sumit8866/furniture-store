import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { TestPay } from "@/components/test-pay";
import { formatPaise } from "@/lib/money";
import { leavePayment } from "@/actions/orders";
import { getOrder } from "@/server/services/orders";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Pay", robots: { index: false } };

export default async function PayPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const customer = await needCustomer(`/pay/${encodeURIComponent(number)}`);
  const order = /^GG[A-Z0-9]{8}$/.test(number) ? await getOrder(customer.id, number) : null;
  if (!order) notFound();
  if (order.status !== "awaiting_payment") redirect(`/account/orders/${number}`);
  const secondsLeft = Math.floor((order.payBy!.getTime() - Date.now()) / 1000);

  return (
    <div className="wrap page narrow">
      <p className="message-tag">Test payment</p>
      <h1>Pay {formatPaise(order.totalPaise)}</h1>
      <p className="page-lead">Order {order.number}. This is a pretend bank, so no real money is used. Never type real card details here.</p>
      <TestPay number={order.number} totalPaise={order.totalPaise} secondsLeft={secondsLeft} />
      <form action={leavePayment}>
        <input type="hidden" name="number" value={order.number} />
        <button type="submit" className="text-link">Cancel and go back to the cart</button>
      </form>
    </div>
  );
}
