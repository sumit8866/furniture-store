import type { Metadata } from "next";
import { TrackForm } from "@/components/track-form";
import { getCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Track an order", robots: { index: false } };

export default async function TrackPage() {
  const customer = await getCustomer();
  return (
    <div className="wrap page narrow">
      <h1>Track an order</h1>
      <p className="page-lead">You do not need to log in. Use the email you ordered with.</p>
      <TrackForm email={customer?.email} />
    </div>
  );
}
