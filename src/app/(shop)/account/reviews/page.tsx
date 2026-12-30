import type { Metadata } from "next";
import Link from "next/link";
import { ProductImage } from "@/components/product-image";
import { Stars } from "@/components/stars";
import { formatDate } from "@/lib/dates";
import { one, type Params } from "@/lib/query";
import { REVIEW_TEXT } from "@/lib/reviews";
import { listBought } from "@/server/services/reviews";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Reviews", robots: { index: false } };

export default async function ReviewsPage({ searchParams }: { searchParams: Params }) {
  const customer = await needCustomer("/account/reviews");
  const bought = await listBought(customer.id);
  const [done, open] = [bought.filter((b) => b.review), bought.filter((b) => !b.review)];
  const sent = one((await searchParams).sent) === "1" && done.length > 0;
  return (
    <>
      <h1>Reviews</h1>
      {sent && <p className="notice" role="status"><b>Thank you for your review.</b> We read it first. Then it shows on the product page.</p>}
      {bought.length === 0 && <div className="empty"><h2>Nothing to review yet</h2><p>You can review a product after we have delivered it.</p><Link href="/account/orders" className="button">See your orders</Link></div>}
      {open.length > 0 && (
        <section className="my-reviews" aria-label="Products you can review">
          <h2>You can review</h2>
          <ul>{open.map((b) => <li key={b.modelId}><ProductImage src={b.image} alt="" sizes="80px" /><div><b>{b.name}</b><small>{b.deliveredAt && `Delivered on ${formatDate(b.deliveredAt)}`}</small></div><Link href={`/account/reviews/${b.productId}`} className="button button-line" aria-label={`Write a review of ${b.name}`}>Write a review</Link></li>)}</ul>
        </section>
      )}
      {done.length > 0 && (
        <section className="my-reviews" aria-label="Your reviews">
          <h2>Your reviews</h2>
          <ul>
            {done.map(({ review: r, ...b }) => (
              <li key={b.modelId}>
                <ProductImage src={b.image} alt="" sizes="80px" />
                <div>
                  <b>{b.name}</b>
                  <Stars rating={r!.rating} />
                  {r!.title && <span>{r!.title}</span>}
                  <p>{r!.body}</p>
                  {r!.reply && <p><b>Answer from the store:</b> {r!.reply}</p>}
                  <small>{REVIEW_TEXT[r!.status]}</small>
                </div>
                <Link href={`/account/reviews/${b.productId}`} className="text-link" aria-label={`Change your review of ${b.name}`}>Change</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
