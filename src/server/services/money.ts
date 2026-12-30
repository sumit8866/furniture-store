import "server-only";
import type { Tx } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { shop } from "@/config/shop";
import { formatPaise } from "@/lib/money";
import { Problem } from "@/lib/problem";
import { split, taxLine, taxYear, type Paper, type PaperLine } from "@/lib/tax";
import { getSettings } from "./settings";

type Order = Row<"orders">;

/* Refunds, invoices and credit notes. The order must be locked before any of these run. */

/* ---------- Papers ---------- */

/** The next number of a series. The counter goes back if the transaction fails, so there are never gaps. */
async function nextNumber(tx: Tx, prefix: string, now: Date) {
  const series = `${prefix}${taxYear(now)}`;
  const row = await tx.paperCounters.put({ series }, {}, { last: 1 });
  return `${series}-${String(row.last).padStart(5, "0")}`;
}

/** Makes the invoice of an order. Asking again gives the same invoice. */
export async function makeInvoice(tx: Tx, order: Order, now: Date): Promise<string> {
  const made = await tx.papers.one({ orderId: order.id, kind: "invoice" });
  if (made) return made.number;
  const items = await tx.orderItems.find({ orderId: order.id }, { sort: { id: 1 } });
  const { seller } = await getSettings(tx);
  const sameState = seller.state === order.shipTo.state;
  const lines: PaperLine[] = items.map((i) => taxLine({ itemId: i.id, name: i.name, sku: i.sku, hsn: i.hsn, quantity: i.quantity, gstPercent: i.gstPercent, totalPaise: i.pricePaise * i.quantity - i.couponPaise }, sameState));
  for (const i of items) if (i.warrantyPaise > 0) lines.push(taxLine({ itemId: i.id, name: `Extra warranty, ${i.years} ${i.years === 1 ? "year" : "years"}: ${i.name}`, sku: "", hsn: shop.warrantyTax.hsn, quantity: i.quantity, gstPercent: shop.warrantyTax.gstPercent, totalPaise: i.warrantyPaise * i.quantity }, sameState));
  const deliveryPaise = order.deliveryPaise - (order.couponPaise - items.reduce((n, i) => n + i.couponPaise, 0));
  if (deliveryPaise > 0) lines.push(taxLine({ itemId: null, name: "Delivery", sku: "", hsn: shop.delivery.hsn, quantity: 1, gstPercent: Math.max(...items.map((i) => i.gstPercent)), totalPaise: deliveryPaise }, sameState));
  const data: Paper = { seller, buyer: order.shipTo, orderNumber: order.number, orderedAt: order.createdAt.toISOString(), lines, totalPaise: lines.reduce((n, l) => n + l.totalPaise, 0) };
  if (data.totalPaise !== order.totalPaise) throw new Error(`Invoice of ${order.number} adds up to ${data.totalPaise}, not ${order.totalPaise}.`);
  const number = await nextNumber(tx, shop.papers.invoice, now);
  await tx.papers.insert({ kind: "invoice", number, orderId: order.id, data, issuedAt: now });
  return number;
}

/** Which pieces money is given back for. Leave it out to spread the amount over the whole order. */
export type Returned = { itemId: number; quantity: number }[];

/** Lowers an invoice that was already made. Without an invoice there is nothing to lower. */
async function makeCreditNote(tx: Tx, order: Order, input: { amountPaise?: number; reason: string; refundId?: number; returned?: Returned }, now: Date) {
  const made = await tx.papers.find({ orderId: order.id }, { sort: { id: 1 } });
  const invoice = made.find((p) => p.kind === "invoice");
  if (!invoice) return;
  const left = made.reduce((n, p) => (p.kind === "invoice" ? n : n - p.data.totalPaise), invoice.data.totalPaise);
  const amount = Math.min(input.amountPaise ?? left, left);
  if (amount <= 0) return;
  const base = invoice.data.lines.flatMap((line) => {
    if (!input.returned) return [line];
    const back = input.returned.find((r) => r.itemId === line.itemId);
    return back ? [{ ...line, quantity: back.quantity, totalPaise: Math.round((line.totalPaise * back.quantity) / line.quantity) }] : [];
  });
  const sameState = invoice.data.seller.state === invoice.data.buyer.state;
  const parts = split(amount, base.map((l) => l.totalPaise));
  const lines = base.map((l, i) => taxLine({ ...l, totalPaise: parts[i]! }, sameState)).filter((l) => l.totalPaise > 0);
  const data: Paper = { ...invoice.data, lines, totalPaise: amount, against: { number: invoice.number, issuedAt: invoice.issuedAt.toISOString() }, reason: input.reason };
  await tx.papers.insert({ kind: "credit_note", number: await nextNumber(tx, shop.papers.creditNote, now), orderId: order.id, refundId: input.refundId, data, issuedAt: now });
}

/* ---------- Refunds ---------- */

/** What the customer paid for this order and what is not given back yet. */
export async function moneyLeft(tx: Tx, orderId: number) {
  const paid = await tx.payments.find({ orderId, status: "paid" }, { sort: { id: 1 } });
  const back = await tx.refunds.find({ orderId });
  return paid.map((p) => ({ paymentId: p.id, leftPaise: p.amountPaise - back.filter((r) => r.paymentId === p.id).reduce((n, r) => n + r.amountPaise, 0) })).filter((p) => p.leftPaise > 0);
}

/** Marks money for refund and makes the credit note. */
export async function oweRefund(tx: Tx, order: Order, input: { amountPaise: number; reason: string; returnId?: number; returned?: Returned }, now: Date) {
  const [payment] = await moneyLeft(tx, order.id);
  if (!payment || input.amountPaise > payment.leftPaise) throw new Problem(payment ? `You can give back up to ${formatPaise(payment.leftPaise)}.` : "There is no money left to give back for this order.", "amountPaise");
  const refund = await tx.refunds.insert({ orderId: order.id, paymentId: payment.paymentId, returnId: input.returnId, amountPaise: input.amountPaise, reason: input.reason, createdAt: now });
  await makeCreditNote(tx, order, { amountPaise: input.amountPaise, reason: input.reason, refundId: refund.id, returned: input.returned }, now);
}

/** For a cancelled order: all the money goes back, and the invoice is lowered to nothing. */
export async function giveAllBack(tx: Tx, order: Order, reason: string, now: Date) {
  for (const payment of await moneyLeft(tx, order.id)) await tx.refunds.insert({ orderId: order.id, paymentId: payment.paymentId, amountPaise: payment.leftPaise, reason, createdAt: now });
  await makeCreditNote(tx, order, { reason }, now);
}
