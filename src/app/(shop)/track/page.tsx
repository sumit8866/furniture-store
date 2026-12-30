import type { Metadata } from "next";
import { TrackForm } from "@/components/track-form";

export const metadata: Metadata = { title: "Track an order", robots: { index: false } };

export default function TrackPage() {
  return (
    <div className="wrap page narrow">
      <h1>Track an order</h1>
      <p className="page-lead">You do not need to log in. Use the phone number from the order.</p>
      <TrackForm />
    </div>
  );
}
