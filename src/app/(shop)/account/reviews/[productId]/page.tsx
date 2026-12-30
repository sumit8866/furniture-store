import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductImage } from "@/components/product-image";
import { ReviewForm } from "@/components/review-form";
import { idOf } from "@/lib/query";
import { findBought } from "@/server/services/reviews";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Write a review", robots: { index: false } };

export default async function WriteReviewPage({ params }: { params: Promise<{ productId: string }> }) {
  const id = idOf((await params).productId);
  if (!id) notFound();
  const customer = await needCustomer(`/account/reviews/${id}`);
  const bought = await findBought(customer.id, id);
  if (!bought) {
    return (
      <>
        <h1>Write a review</h1>
        <div className="empty"><h2>Only for buyers</h2><p>You can review a product after you bought it here and we delivered it. That keeps reviews honest.</p><Link href="/account/reviews" className="button">Products you can review</Link></div>
      </>
    );
  }
  const r = bought.review;
  return (
    <>
      <h1>{r ? "Change your review" : "Write a review"}</h1>
      <div className="review-product"><ProductImage src={bought.image} alt="" sizes="80px" /><b>{bought.name}</b></div>
      <ReviewForm productId={bought.productId} start={{ rating: r ? String(r.rating) : "", title: r?.title ?? "", body: r?.body ?? "", author: r?.author ?? customer.name.split(" ")[0] ?? "" }} changed={r !== null} />
    </>
  );
}
