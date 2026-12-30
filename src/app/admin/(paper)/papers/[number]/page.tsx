import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaperSheet } from "@/components/paper-sheet";
import { getPaperForStaff } from "@/server/admin/orders";
import { needStaff } from "@/server/staff";

type Props = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number } = await params;
  return { title: { absolute: /^[A-Z0-9-]{4,16}$/.test(number) ? number : "Paper" } };
}

export default async function StaffPaperPage({ params }: Props) {
  const { number } = await params;
  await needStaff("orders", `/admin/papers/${encodeURIComponent(number)}`);
  const paper = /^[A-Z0-9-]{4,16}$/.test(number) ? await getPaperForStaff(number) : null;
  if (!paper) notFound();
  return <PaperSheet paper={paper} back={[`/admin/orders/${paper.data.orderNumber}`, "Back to the order"]} />;
}
