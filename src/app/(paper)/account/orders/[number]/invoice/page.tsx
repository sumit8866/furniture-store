import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaperSheet } from "@/components/paper-sheet";
import { one, type Params } from "@/lib/query";
import { getPaper } from "@/server/services/orders";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Invoice", robots: { index: false } };

/** The invoice of the customer's own order, or one of its credit notes with ?paper=. */
export default async function InvoicePage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Params }) {
  const { number } = await params;
  const wanted = one((await searchParams).paper, 16);
  const customer = await needCustomer(`/account/orders/${encodeURIComponent(number)}`);
  const paper = /^GG[A-Z0-9]{8}$/.test(number) ? await getPaper(customer.id, number, wanted || undefined) : null;
  if (!paper) notFound();
  return <PaperSheet paper={paper} back={[`/account/orders/${number}`, "Back to your order"]} />;
}
