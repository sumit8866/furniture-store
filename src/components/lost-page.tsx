import Form from "next/form";
import Link from "next/link";
import { getNavigation } from "@/server/services/catalogue";
import { getCollectionCards } from "@/server/services/home";
import { Icon } from "./icons";
import { ProductImage } from "./product-image";
import { ProductRow } from "./product-row";

/** The number 404, with an armchair in place of the zero. */
export const Lost404 = () => (
  <p className="lost-number" role="img" aria-label="404">
    <span aria-hidden="true">4</span><ProductImage src="/art/armchair/plain?c=d09a35&w=12343b&m=wing" alt="" eager sizes="300px" /><span aria-hidden="true">4</span>
  </p>
);

/** Shown for a link that leads nowhere. It helps people to go on shopping. */
export async function LostPage() {
  const [rooms, products] = await Promise.all([getNavigation(), getCollectionCards("best-sellers")]);
  // Two from each room, so the tiles show the whole shop.
  const categories = rooms.flatMap((r) => r.children.filter((c) => c.imageUrl).slice(0, 2)).slice(0, 7);
  return (
    <>
      <div className="wrap lost">
        <Lost404 />
        <h1>Take a seat. This page is not here</h1>
        <p>The link may be old, or the product may be gone. Search for it, or choose something below.</p>
        <Form action="/search" className="lost-search" role="search">
          <input name="q" type="search" required maxLength={80} placeholder="What are you looking for?" aria-label="What are you looking for?" autoComplete="off" />
          <button type="submit" className="button button-accent"><Icon name="search" size={19} />Search</button>
        </Form>
        <ul className="lost-links">
          <li><Link href="/"><Icon name="home" size={19} />Home page</Link></li>
          <li><Link href="/track"><Icon name="truck" size={19} />Track an order</Link></li>
          <li><Link href="/help"><Icon name="help" size={19} />Help</Link></li>
        </ul>
      </div>
      {categories.length > 0 && (
        <section className="section wrap" aria-label="Popular categories">
          <div className="section-head"><h2>Popular categories</h2></div>
          <ul className="tiles">{categories.map((c) => <li key={c.slug}><Link href={`/collection/${c.slug}`}><ProductImage src={c.imageUrl!} alt="" /><span>{c.name}</span></Link></li>)}</ul>
        </section>
      )}
      <ProductRow title="Bestsellers" items={products} href="/collection/best-sellers" />
    </>
  );
}
